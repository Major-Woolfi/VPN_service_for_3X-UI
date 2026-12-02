import assert from "node:assert/strict";
import test from "node:test";

import { shouldFetchClientLink } from "./link-state";

test("F5: активная подписка запрашивает ссылку после завершения авторизации", () => {
  assert.equal(
    shouldFetchClientLink({
      authLoading: false,
      hasUser: true,
      activeSubscription: true,
      linkFailed: false,
      cachedForCurrentKey: false,
    }),
    true,
  );
});

test("F5: производное состояние загрузки не блокирует запрос", () => {
  assert.equal(
    shouldFetchClientLink({
      authLoading: false,
      hasUser: true,
      activeSubscription: true,
      linkFailed: false,
      cachedForCurrentKey: false,
    }),
    true,
  );
});

test("F5: кэш текущего ключа и ошибочный запрос не вызывают повтор", () => {
  assert.equal(
    shouldFetchClientLink({
      authLoading: false,
      hasUser: true,
      activeSubscription: true,
      linkFailed: false,
      cachedForCurrentKey: true,
    }),
    false,
  );
  assert.equal(
    shouldFetchClientLink({
      authLoading: false,
      hasUser: true,
      activeSubscription: true,
      linkFailed: true,
      cachedForCurrentKey: false,
    }),
    false,
  );
});

test("F5: гость и незавершённая авторизация не запрашивают ссылку", () => {
  assert.equal(
    shouldFetchClientLink({
      authLoading: true,
      hasUser: true,
      activeSubscription: true,
      linkFailed: false,
      cachedForCurrentKey: false,
    }),
    false,
  );
  assert.equal(
    shouldFetchClientLink({
      authLoading: false,
      hasUser: false,
      activeSubscription: true,
      linkFailed: false,
      cachedForCurrentKey: false,
    }),
    false,
  );
});
