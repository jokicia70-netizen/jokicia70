export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let url = "";
  if (typeof input === "string") {
    url = input;
  } else if (input instanceof URL) {
    url = input.toString();
  } else if (input && typeof input === "object" && "url" in input) {
    url = (input as any).url;
  }

  const backendUrl = localStorage.getItem("SETTINGS_BACKEND_URL");
  if (backendUrl) {
    const cleanedBackend = backendUrl.trim().replace(/\/+$/, "");
    
    if (url.startsWith("/api/")) {
      url = `${cleanedBackend}${url}`;
    } else if (
      url.includes("/api/") && 
      (
        url.startsWith(window.location.origin) || 
        url.startsWith("tauri://") || 
        url.startsWith("http://tauri.localhost") || 
        url.startsWith("http://localhost:") || 
        url.startsWith("http://127.0.0.1:")
      )
    ) {
      const apiPath = "/api/" + url.split("/api/")[1];
      url = `${cleanedBackend}${apiPath}`;
    }
  }

  if (typeof input === "string") {
    return fetch(url, init);
  } else if (input instanceof URL) {
    return fetch(url, init);
  } else {
    const newRequest = new Request(url, input as any);
    return fetch(newRequest, init);
  }
}
