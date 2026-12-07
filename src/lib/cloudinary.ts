import { API_BASE_URL, API_ENDPOINTS, authStorage } from "@/lib/apiConfig";

interface CloudinaryUploadResponse {
  success?: boolean;
  secureUrl?: string;
  error?: string;
}

export async function uploadImageToCloudinary(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);

  const token = authStorage.getToken();
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const uploadUrl = `${API_BASE_URL}${API_ENDPOINTS.UPLOADS.IMAGE}`;
  const response = await fetch(uploadUrl, {
    method: "POST",
    headers,
    body: formData,
    credentials: "include",
  });
  const result = (await response.json().catch(() => ({}))) as CloudinaryUploadResponse;

  if (!response.ok || !result.secureUrl) {
    throw new Error(result.error || `Không thể tải ảnh lên máy chủ (HTTP ${response.status}).`);
  }

  return result.secureUrl;
}