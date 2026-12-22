const APP_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HOST_ID_PATTERN = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/;
const SESSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ATTACH_ARGUMENT_KEYS = new Set([
  "appId",
  "hostId",
  "agentControllerSessionId",
  "adapterEndpoint",
  "credentialRef",
]);

export function parseGitHubCopilotAgentControllerBootstrap(args) {
  if (
    !args ||
    typeof args !== "object" ||
    Array.isArray(args) ||
    Object.keys(args).some((key) => !ATTACH_ARGUMENT_KEYS.has(key)) ||
    typeof args.appId !== "string" ||
    args.appId.length > 64 ||
    !APP_ID_PATTERN.test(args.appId) ||
    typeof args.hostId !== "string" ||
    args.hostId.length > 128 ||
    !HOST_ID_PATTERN.test(args.hostId) ||
    typeof args.agentControllerSessionId !== "string" ||
    !SESSION_ID_PATTERN.test(args.agentControllerSessionId)
  ) {
    return invalid("invalid_attach_request", "Agent controller attach arguments are invalid.");
  }

  const adapterEndpoint = parseAdapterEndpoint(args.adapterEndpoint, args.appId, args.hostId);
  if (!adapterEndpoint) {
    return invalid("invalid_adapter_endpoint", "The adapter endpoint must be the app-and-host-scoped loopback WebSocket.");
  }

  const credentialRef = parseCredentialRef(args.credentialRef, args.appId, args.hostId);
  if (!credentialRef) {
    return invalid(
      "invalid_credential_ref",
      "The credential reference must identify this app and host in the operating-system credential store.",
    );
  }

  return {
    success: true,
    data: {
      appId: args.appId,
      hostId: args.hostId,
      agentControllerSessionId: args.agentControllerSessionId,
      adapterEndpoint,
      credentialRef,
    },
  };
}

export function createGitHubCopilotAgentControllerBootstrap({
  appId,
  hostId,
  relayUrl,
  agentControllerSessionId,
  credentialRef,
}) {
  const adapterEndpoint = new URL(relayUrl);
  switch (adapterEndpoint.protocol) {
    case "http:":
      adapterEndpoint.protocol = "ws:";
      break;
    case "https:":
      adapterEndpoint.protocol = "wss:";
      break;
  }
  adapterEndpoint.pathname =
    `/v1/apps/${encodeURIComponent(appId)}` +
    `/automation-hosts/${encodeURIComponent(hostId)}/agent-controller`;
  adapterEndpoint.search = "";
  adapterEndpoint.hash = "";

  return {
    appId,
    hostId,
    agentControllerSessionId,
    adapterEndpoint: adapterEndpoint.href,
    credentialRef,
  };
}

function parseAdapterEndpoint(value, appId, hostId) {
  if (typeof value !== "string") {
    return undefined;
  }

  try {
    const url = new URL(value);
    if (
      url.protocol !== "ws:" ||
      !["127.0.0.1", "[::1]"].includes(url.hostname) ||
      !url.port ||
      url.pathname !==
        `/v1/apps/${encodeURIComponent(appId)}/automation-hosts/${encodeURIComponent(hostId)}/agent-controller` ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return undefined;
    }
    return url.href;
  } catch {
    return undefined;
  }
}

function parseCredentialRef(value, appId, hostId) {
  if (typeof value !== "string") {
    return undefined;
  }

  try {
    const url = new URL(value);
    if (
      url.protocol !== "os-credential:" ||
      url.hostname !== "mrp" ||
      url.pathname !== `/${appId}/${hostId}` ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return undefined;
    }
    return value;
  } catch {
    return undefined;
  }
}

function invalid(code, message) {
  return {
    success: false,
    code,
    message,
  };
}
