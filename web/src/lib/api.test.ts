import assert from "node:assert/strict";
import test from "node:test";

import { ApiError, fetchJson, logoutUser, SESSION_HOST_EVENT, writeStoredUser } from "./api";
import { t } from "./i18n";

type FetchHandler = (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response>;

function installFetch(handler: FetchHandler): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input, init) => handler(input, init)) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function installLocalStorage(seed: Record<string, string> = {}): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = new Map(Object.entries(seed));
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      get length() {
        return store.size;
      },
    },
  });
  return () => {
    if (descriptor) {
      Object.defineProperty(globalThis, "localStorage", descriptor);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  };
}

function installWindow(dispatchEvent: (event: Event) => boolean): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: { dispatchEvent },
  });
  return () => {
    if (descriptor) {
      Object.defineProperty(globalThis, "window", descriptor);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  };
}

test("fetchJson returns the payload without the auth_expired flag", async () => {
  const restore = installFetch(() => jsonResponse({ status: "ok", auth_expired: false }));
  try {
    const result = await fetchJson<Record<string, unknown>>("/api/bot/health");
    assert.deepEqual(result, { status: "ok" });
  } finally {
    restore();
  }
});

test("fetchJson maps upstream codes to localized messages", async () => {
  const cases: Array<[string, number]> = [
    ["bot_api_unavailable", 503],
    ["bot_api_timeout", 504],
    ["internal_server_error", 500],
  ];

  for (const [code, status] of cases) {
    const restore = installFetch(() => jsonResponse({ code }, status));
    try {
      await assert.rejects(fetchJson("/api/admin/health"), (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, status, code);
        assert.equal(error.code, code);
        assert.equal(error.message, t(`texts.api_${code}`));
        return true;
      });
    } finally {
      restore();
    }
  }
});

test("fetchJson maps validation errors to a localized message", async () => {
  const restore = installFetch(() => jsonResponse({ detail: [{ msg: "First" }, "Second"] }, 422));
  try {
    await assert.rejects(fetchJson("/api/bot/profile"), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 422);
      assert.equal(error.message, t("texts.api_validation_error", { count: 2 }));
      return true;
    });
  } finally {
    restore();
  }
});

test("fetchJson exposes auth_expired and separates service errors", async () => {
  const restore = installFetch(() =>
    jsonResponse({ code: "unauthorized", auth_expired: true }, 401),
  );
  try {
    await assert.rejects(fetchJson("/api/bot/profile"), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 401);
      assert.equal(error.authExpired, true);
      assert.equal(error.message, t("texts.api_unauthorized"));
      return true;
    });
  } finally {
    restore();
  }
});

test("fetchJson maps a network failure to a service-unavailable error", async () => {
  const restore = installFetch(() => {
    throw new TypeError("network down");
  });
  try {
    await assert.rejects(fetchJson("/api/bot/health"), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 503);
      assert.equal(error.code, "network");
      assert.equal(error.message, t("texts.api_unavailable"));
      return true;
    });
  } finally {
    restore();
  }
});

test("fetchJson applies params to machine-code messages", async () => {
  const cases = [
    {
      code: "csv_import_failed",
      params: { count: 3 },
      expectedCode: "csv_import_failed",
      message: t("texts.api_csv_import_failed", { count: 3 }),
    },
    {
      code: "too_many_attempts",
      params: { lockout: 30 },
      expectedCode: "too_many_attempts",
      message: t("texts.api_too_many_attempts", { lockout: 30 }),
    },
  ];

  for (const item of cases) {
    const restore = installFetch(() => jsonResponse({ code: item.code, params: item.params }, 400));
    try {
      await assert.rejects(fetchJson("/api/bot/profile"), (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 400);
        assert.equal(error.code, item.expectedCode);
        assert.equal(error.message, item.message);
        return true;
      });
    } finally {
      restore();
    }
  }
});

test("fetchJson maps a timeout to 504", async () => {
  const restoreStorage = installLocalStorage();
  let calls = 0;
  let seenSignal: AbortSignal | undefined;
  const restoreFetch = installFetch((_input, init) => {
    calls += 1;
    const signal = init?.signal;
    seenSignal = signal ?? undefined;
    return new Promise<Response>((_resolve, reject) => {
      if (!signal) {
        reject(new Error("missing abort signal"));
        return;
      }
      if (signal.aborted) {
        reject(new DOMException("Timeout", "TimeoutError"));
        return;
      }
      signal.addEventListener("abort", () => reject(new DOMException("Timeout", "TimeoutError")), {
        once: true,
      });
    });
  });

  try {
    localStorage.clear();
    await assert.rejects(fetchJson("/api/bot/health", { timeoutMs: 5 }), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 504);
      assert.equal(error.code, "timeout");
      assert.equal(error.message, t("texts.api_timeout"));
      return true;
    });
    assert.ok(seenSignal instanceof AbortSignal);
    assert.equal(calls, 1);
  } finally {
    restoreFetch();
    restoreStorage();
  }
});

test("logoutUser propagates a network failure without clearing stored auth data", async () => {
  const restoreStorage = installLocalStorage({ vpn_user: JSON.stringify({ id: 1 }) });
  const restoreFetch = installFetch(() => {
    throw new TypeError("network down");
  });
  try {
    await assert.rejects(logoutUser(), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 503);
      return true;
    });
    assert.ok(localStorage.getItem("vpn_user"));
  } finally {
    restoreFetch();
    restoreStorage();
  }
});

test("client placeholder replacement keeps replacement patterns literal", () => {
  assert.ok(t("texts.api_csv_import_failed", { count: "$&" }).includes("$&"));
});

test("writeStoredUser strips VPN config and tokens from localStorage", () => {
  const restoreStorage = installLocalStorage();
  try {
    writeStoredUser({
      id: 1,
      language: "ru",
      token: "secret-token",
      subscription: {
        status: "active",
        vpn_url: "https://secret",
        json_url: "https://secret/json",
      },
    });
    const stored = JSON.parse(localStorage.getItem("vpn_user") ?? "{}");
    assert.deepEqual(stored, {
      id: 1,
      language: "ru",
      subscription: { status: "active" },
    });
  } finally {
    restoreStorage();
  }
});

test("fetchJson clears stored auth data and notifies the session host on expired auth", async () => {
  const restoreStorage = installLocalStorage({
    vpn_user: JSON.stringify({ id: 1 }),
  });
  let events = 0;
  let eventType = "";
  const restoreWindow = installWindow((event) => {
    events += 1;
    eventType = event.type;
    return true;
  });
  const restoreFetch = installFetch(() =>
    jsonResponse({ code: "unauthorized", auth_expired: true }, 401),
  );

  try {
    await assert.rejects(fetchJson("/api/bot/profile"), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 401);
      assert.equal(error.authExpired, true);
      return true;
    });
    assert.equal(localStorage.getItem("vpn_user"), null);
    assert.equal(events, 1);
    assert.equal(eventType, SESSION_HOST_EVENT);
  } finally {
    restoreFetch();
    restoreWindow();
    restoreStorage();
  }
});
