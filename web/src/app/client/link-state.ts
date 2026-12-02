export interface ClientLinkFetchInput {
  authLoading: boolean;
  hasUser: boolean;
  activeSubscription: boolean;
  linkFailed: boolean;
  cachedForCurrentKey: boolean;
}

export function shouldFetchClientLink(input: ClientLinkFetchInput): boolean {
  return (
    !input.authLoading &&
    input.hasUser &&
    input.activeSubscription &&
    !input.linkFailed &&
    !input.cachedForCurrentKey
  );
}
