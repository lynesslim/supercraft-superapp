/**
 * Google Drive OAuth2 helper for creating client folders and uploading files
 * to a personal Google Drive using a long-lived refresh token.
 */

export async function getGoogleDriveAccessToken(): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing Google Drive OAuth2 credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN).",
    );
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const data = (await response.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !data.access_token) {
    throw new Error(
      data.error_description ?? data.error ?? "Failed to refresh Google Drive access token.",
    );
  }

  return data.access_token;
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentFolderId: string,
): Promise<{ id: string; webViewLink: string }> {
  const response = await fetch(
    "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
        parents: [parentFolderId],
      }),
    },
  );

  const data = (await response.json()) as {
    id?: string;
    webViewLink?: string;
    error?: { message?: string };
  };

  if (!response.ok || !data.id) {
    throw new Error(data.error?.message ?? "Failed to create Google Drive folder.");
  }

  return {
    id: data.id,
    webViewLink: data.webViewLink ?? `https://drive.google.com/drive/folders/${data.id}`,
  };
}

export async function uploadFileToDrive(
  accessToken: string,
  options: {
    name: string;
    mimeType: string;
    data: Uint8Array | Buffer;
    parentFolderId: string;
  },
): Promise<{ id: string; webViewLink?: string }> {
  const boundary = `supercraft_boundary_${crypto.randomUUID().replace(/-/g, "")}`;
  const metadata = JSON.stringify({
    name: options.name,
    parents: [options.parentFolderId],
  });

  const headerPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: ${options.mimeType}\r\n\r\n`,
    "utf-8",
  );
  const footerPart = Buffer.from(`\r\n--${boundary}--`, "utf-8");
  const bodyBuffer = Buffer.concat([headerPart, Buffer.from(options.data), footerPart]);

  const response = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: bodyBuffer,
    },
  );

  const data = (await response.json()) as {
    id?: string;
    webViewLink?: string;
    error?: { message?: string };
  };

  if (!response.ok || !data.id) {
    throw new Error(data.error?.message ?? `Failed to upload ${options.name} to Google Drive.`);
  }

  return { id: data.id, webViewLink: data.webViewLink };
}
