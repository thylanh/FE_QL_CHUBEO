"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { authStorage, apiClient, warmupApiServer, startServerKeepAlive } from "@/lib/apiConfig";
import { Branch, User } from "@/type/interface";
import { useRouter } from "next/navigation";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (
    username: string,
    password: string,
    remember?: boolean,
    branchId?: string
  ) => Promise<{ success: boolean; error?: string; user?: User }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setSessionBranch: (branch: Pick<Branch, "id" | "code" | "name" | "status" | "isHeadquarters" | "tableCount">) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();

  const refreshSession = useCallback(async () => {
    const activeToken = authStorage.getToken();
    if (!activeToken) return;
    try {
      const meRes = await apiClient.auth.me();
      if (meRes.success && meRes.data && "user" in meRes.data && meRes.data.user) {
        const nextUser = meRes.data.user;
        const remember = typeof window !== "undefined" && !!localStorage.getItem("bunchubeo_token");
        authStorage.setUser(nextUser, remember);
        setUser((prev) => {
          if (
            prev &&
            prev.id === nextUser.id &&
            prev.name === nextUser.name &&
            prev.email === nextUser.email &&
            prev.role === nextUser.role &&
            prev.status === nextUser.status &&
            prev.branchId === nextUser.branchId &&
            prev.branchName === nextUser.branchName &&
            prev.branch?.id === nextUser.branch?.id &&
            prev.branch?.name === nextUser.branch?.name &&
            prev.branch?.tableCount === nextUser.branch?.tableCount
          ) {
            return prev;
          }
          return nextUser;
        });
      } else if (meRes.status === 401) {
        authStorage.clear();
        setUser(null);
        setToken(null);
      }
    } catch {
      // Giữ thông tin từ storage nếu mạng tạm lỗi
    }
  }, []);

  // 1. Khởi tạo và khôi phục trạng thái đăng nhập khi tải lại trang (Reload)
  const initializeAuth = useCallback(async () => {
    try {
      const storedUser = authStorage.getUser();
      const storedToken = authStorage.getToken();
      if (storedToken && storedUser) {
        setUser(storedUser);
        setToken(storedToken);
      } else if (storedUser || storedToken) {
        authStorage.clear();
      }
    } catch (err) {
      console.error("Lỗi khi kiểm tra phiên đăng nhập:", err);
    } finally {
      setIsLoading(false);
    }
    // Đồng bộ ngầm với GET /api/auth/me để lấy branchId, branch mới nhất từ session
    if (authStorage.getToken()) {
      void refreshSession();
    }
  }, [refreshSession]);

  useEffect(() => {
    warmupApiServer();
    startServerKeepAlive();
    void initializeAuth();
  }, [initializeAuth]);

  const setSessionBranch = useCallback(
    (branch: Pick<Branch, "id" | "code" | "name" | "status" | "isHeadquarters" | "tableCount">) => {
      setUser((prev) => {
        if (!prev) return prev;
        const updated: User = {
          ...prev,
          branchId: branch.id,
          branchName: branch.name,
          branch,
        };
        const remember = typeof window !== "undefined" && !!localStorage.getItem("bunchubeo_token");
        authStorage.setUser(updated, remember);
        return updated;
      });
    },
    []
  );

  // 2. Hàm đăng nhập
  const login = async (username: string, password: string, remember: boolean = true, branchId?: string) => {
    setIsLoading(true);
    try {
      const res = await apiClient.auth.login(username, password, remember, branchId);
      if (res.success && res.data) {
        setUser(res.data.user);
        setToken(res.data.token);
        router.push("/");
        return { success: true, user: res.data.user };
      } else {
        return { success: false, error: res.error || "Đăng nhập không thành công." };
      }
    } catch {
      return { success: false, error: "Lỗi mạng khi đăng nhập." };
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Hàm đăng xuất
  const logout = async () => {
    setIsLoading(true);
    try {
      await apiClient.auth.logout();
    } catch (err) {
      console.warn("Lỗi khi gọi API đăng xuất:", err);
    } finally {
      authStorage.clear();
      setUser(null);
      setToken(null);
      setIsLoading(false);
      router.push("/signin");
    }
  };
  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        refreshSession,
        setSessionBranch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth phải được sử dụng bên trong AuthProvider");
  }
  return context;
};
