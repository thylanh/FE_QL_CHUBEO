"use client";
import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebar } from "../context/SidebarContext";
import { useAuth } from "../context/AuthContext";
import { Role } from "../type/interface";
import { invalidateAllCache, markAllCacheStale } from "../lib/apiConfig";
import {
  BoxCubeIcon,
  CalenderIcon,
  ChevronDownIcon,
  DollarLineIcon,
  GridIcon,
  HorizontaLDots,
  ListIcon,
  PageIcon,
  PieChartIcon,
  PlugInIcon,
  TableIcon,
} from "../icons/index";

type SubItem = {
  name: string;
  path: string;
  pro?: boolean;
  new?: boolean;
  roles?: Role[];
};

type NavItem = {
  name: string;
  icon: React.ReactNode;
  path?: string;
  roles?: Role[];
  subItems?: SubItem[];
};

type OpenSubmenu = {
  type: "main" | "others";
  name: string;
};

const navItems: NavItem[] = [
  {
    icon: <GridIcon />,
    name: "Bảng điều khiển",
    subItems: [{ name: "Tổng quan cửa hàng", path: "/", pro: false }],
  },
  {
    icon: <CalenderIcon />,
    name: "Lịch làm việc & Đăng ký ca",
    path: "/calendar",
  },
  {
    icon: <DollarLineIcon />,
    name: "Bảng lương của tôi",
    path: "/payroll",
    roles: ["STAFF"],
  },
  {
    name: "Bán hàng & POS",
    icon: <ListIcon />,
    subItems: [
      { name: "Tạo đơn hàng", path: "/form-elements", pro: false },
      { name: "Quản lý đơn hàng", path: "/orders", pro: false },
      { name: "Sổ thu chi", path: "/cashbook", pro: false, roles: ["ADMIN", "MANAGER", "STAFF"] },
    ],
  },
  {
    name: "Thực đơn & Giá",
    icon: <TableIcon />,
    path: "/basic-tables",
  },
  {
    name: "Quản lý kho",
    icon: <PageIcon />,
    subItems: [
      { name: "Danh sách nguyên liệu", path: "/inventory", pro: false },
      { name: "Xuất nhập tồn kho", path: "/inventory/transactions", pro: false, roles: ["ADMIN", "MANAGER"] },
    ],
  },
];

const othersItems: NavItem[] = [
  {
    icon: <BoxCubeIcon />,
    name: "Hồ sơ & Chi nhánh",
    path: "/branches",
    roles: ["ADMIN", "MANAGER"],
  },
  {
    icon: <PieChartIcon />,
    name: "Báo Cáo & Thống kê",
    roles: ["ADMIN", "MANAGER"],
    subItems: [
      { name: "Báo cáo tháng", path: "/reports", pro: false, roles: ["ADMIN", "MANAGER"] },
    ],
  },
  {
    icon: <PlugInIcon />,
    name: "Quản lý nhân sự",
    roles: ["ADMIN", "MANAGER"],
    subItems: [
      { name: "Danh sách nhân viên", path: "/employees", pro: false, roles: ["ADMIN", "MANAGER"] },
      { name: "Đăng ký nhân viên", path: "/employees/register", pro: false, roles: ["ADMIN", "MANAGER"] },
      { name: "Tạo tài khoản người dùng", path: "/employees/account", pro: false, roles: ["ADMIN"] },
    ],
  },
];

const AppSidebar: React.FC = () => {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered, triggerRefresh, toggleMobileSidebar } = useSidebar();
  const { user } = useAuth();
  const pathname = usePathname();

  const handleNavClick = useCallback(
    (targetPath?: string) => {
      if (!targetPath) return;

      // Nếu đang mở trên mobile, đóng sidebar sau khi chọn
      if (isMobileOpen) {
        toggleMobileSidebar();
      }

      // Nếu bấm vào chính trang đang đứng -> xóa hẳn cache & kích hoạt refresh để tải lại ngay
      if (pathname === targetPath) {
        invalidateAllCache();
        triggerRefresh();
        return;
      }

      // Khi chuyển sang NavItem khác: đánh dấu dữ liệu cũ là stale (SWR)
      // để trang mới hiển thị dữ liệu cache tức thì và đồng thời gọi API cập nhật lại dữ liệu mới
      markAllCacheStale();
    },
    [pathname, isMobileOpen, toggleMobileSidebar, triggerRefresh]
  );

  const canAccess = useCallback(
    (roles?: Role[]) => !roles || (!!user && roles.includes(user.role)),
    [user]
  );

  const isItemVisible = useCallback(
    (nav: NavItem): boolean => {
      if (nav.roles && !canAccess(nav.roles)) {
        return false;
      }
      if (nav.subItems) {
        const visibleSubItems = nav.subItems.filter((subItem) => canAccess(subItem.roles));
        return visibleSubItems.length > 0;
      }
      return !!nav.path;
    },
    [canAccess]
  );

  const visibleNavItems = useMemo(
    () => navItems.filter(isItemVisible),
    [isItemVisible]
  );

  const visibleOthersItems = useMemo(
    () => othersItems.filter(isItemVisible),
    [isItemVisible]
  );

  const [openSubmenu, setOpenSubmenu] = useState<OpenSubmenu | null>(null);
  const [closedSubmenuPath, setClosedSubmenuPath] = useState<string | null>(null);
  const [subMenuHeight, setSubMenuHeight] = useState<Record<string, number>>({});
  const subMenuRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const isActive = useCallback((path: string) => path === pathname, [pathname]);

  const activeSubmenu = useMemo(() => {
    const mainMatch = visibleNavItems.find((nav) =>
      nav.subItems?.some((subItem) => canAccess(subItem.roles) && subItem.path === pathname)
    );
    if (mainMatch) return { type: "main" as const, name: mainMatch.name };

    const othersMatch = visibleOthersItems.find((nav) =>
      nav.subItems?.some((subItem) => canAccess(subItem.roles) && subItem.path === pathname)
    );
    if (othersMatch) return { type: "others" as const, name: othersMatch.name };

    return null;
  }, [visibleNavItems, visibleOthersItems, canAccess, pathname]);

  const visibleSubmenu = closedSubmenuPath === pathname
    ? null
    : openSubmenu ?? activeSubmenu;

  useEffect(() => {
    if (visibleSubmenu) {
      const key = visibleSubmenu.name;
      if (subMenuRefs.current[key]) {
        setSubMenuHeight((prevHeights) => ({
          ...prevHeights,
          [key]: subMenuRefs.current[key]?.scrollHeight || 0,
        }));
      }
    }
  }, [visibleSubmenu]);

  const handleSubmenuToggle = (name: string, menuType: "main" | "others") => {
    if (visibleSubmenu?.type === menuType && visibleSubmenu.name === name) {
      if (activeSubmenu?.type === menuType && activeSubmenu.name === name) {
        setClosedSubmenuPath(pathname);
      }
      setOpenSubmenu(null);
      return;
    }

    setClosedSubmenuPath(null);
    setOpenSubmenu(() => {
      if (openSubmenu?.type === menuType && openSubmenu.name === name) {
        return null;
      }
      return { type: menuType, name };
    });
  };

  const renderMenuItems = (
    items: NavItem[],
    menuType: "main" | "others"
  ) => (
    <ul className="flex flex-col gap-4">
      {items.map((nav) => {
        const visibleSubItems = nav.subItems?.filter((subItem) => canAccess(subItem.roles)) || [];
        const isSubmenuOpen = visibleSubmenu?.type === menuType && visibleSubmenu?.name === nav.name;

        return (
          <li key={nav.name}>
            {nav.subItems ? (
              <button
                onClick={() => handleSubmenuToggle(nav.name, menuType)}
                className={`menu-item group ${
                  isSubmenuOpen ? "menu-item-active" : "menu-item-inactive"
                } cursor-pointer ${
                  !isExpanded && !isHovered ? "lg:justify-center" : "lg:justify-start"
                }`}
              >
                <span
                  className={`${
                    isSubmenuOpen ? "menu-item-icon-active" : "menu-item-icon-inactive"
                  }`}
                >
                  {nav.icon}
                </span>
                {(isExpanded || isHovered || isMobileOpen) && (
                  <span className="menu-item-text">{nav.name}</span>
                )}
                {(isExpanded || isHovered || isMobileOpen) && (
                  <ChevronDownIcon
                    className={`ml-auto w-5 h-5 transition-transform duration-200 ${
                      isSubmenuOpen ? "rotate-180 text-brand-500" : ""
                    }`}
                  />
                )}
              </button>
            ) : (
              nav.path && (
                <Link
                  href={nav.path}
                  onClick={() => handleNavClick(nav.path)}
                  className={`menu-item group ${
                    isActive(nav.path) ? "menu-item-active" : "menu-item-inactive"
                  }`}
                >
                  <span
                    className={`${
                      isActive(nav.path) ? "menu-item-icon-active" : "menu-item-icon-inactive"
                    }`}
                  >
                    {nav.icon}
                  </span>
                  {(isExpanded || isHovered || isMobileOpen) && (
                    <span className="menu-item-text">{nav.name}</span>
                  )}
                </Link>
              )
            )}

            {nav.subItems && (isExpanded || isHovered || isMobileOpen) && (
              <div
                ref={(el) => {
                  subMenuRefs.current[nav.name] = el;
                }}
                className="overflow-hidden transition-all duration-300"
                style={{
                  height: isSubmenuOpen ? `${subMenuHeight[nav.name] || 0}px` : "0px",
                }}
              >
                <ul className="mt-2 space-y-1 ml-9">
                  {visibleSubItems.map((subItem) => (
                    <li key={subItem.name}>
                      <Link
                        href={subItem.path}
                        onClick={() => handleNavClick(subItem.path)}
                        className={`menu-dropdown-item ${
                          isActive(subItem.path)
                            ? "menu-dropdown-item-active"
                            : "menu-dropdown-item-inactive"
                        }`}
                      >
                        {subItem.name}
                        <span className="flex items-center gap-1 ml-auto">
                          {subItem.new && (
                            <span
                              className={`ml-auto ${
                                isActive(subItem.path)
                                  ? "menu-dropdown-badge-active"
                                  : "menu-dropdown-badge-inactive"
                              } menu-dropdown-badge `}
                            >
                              new
                            </span>
                          )}
                          {subItem.pro && (
                            <span
                              className={`ml-auto ${
                                isActive(subItem.path)
                                  ? "menu-dropdown-badge-active"
                                  : "menu-dropdown-badge-inactive"
                              } menu-dropdown-badge `}
                            >
                              pro
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <aside
      className={`fixed mt-16 flex flex-col lg:mt-0 top-0 px-5 left-0 bg-white dark:bg-gray-900 dark:border-gray-800 text-gray-900 h-screen transition-all duration-300 ease-in-out z-50 border-r border-gray-200 
        ${isExpanded || isMobileOpen
          ? "w-[290px]"
          : isHovered
            ? "w-[290px]"
            : "w-[90px]"
        }
        ${isMobileOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        className={`py-6 flex ${!isExpanded && !isHovered ? "lg:justify-center" : "justify-start"
          }`}
      >
        <Link href="/" onClick={() => handleNavClick("/")}>
          {isExpanded || isHovered || isMobileOpen ? (
            <div className="flex items-center gap-3 px-2 py-1">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-bold text-2xl shadow-lg shadow-amber-500/25 ring-2 ring-amber-400/20">
                🥢
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-amber-600 dark:text-amber-400 text-lg leading-none tracking-tight">
                    Bún Chú Béo
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                    Món Ngon Hà Thành
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-bold text-2xl shadow-lg shadow-amber-500/25">
              🥢
            </div>
          )}
        </Link>
      </div>
      <div className="flex flex-col overflow-y-auto duration-300 ease-linear no-scrollbar">
        <nav className="mb-6">
          <div className="flex flex-col gap-4">
            {visibleNavItems.length > 0 && (
              <div>
                <h2
                  className={`mb-4 text-xs uppercase flex leading-[20px] text-gray-400 ${
                    !isExpanded && !isHovered ? "lg:justify-center" : "justify-start"
                  }`}
                >
                  {isExpanded || isHovered || isMobileOpen ? (
                    "Menu"
                  ) : (
                    <HorizontaLDots />
                  )}
                </h2>
                {renderMenuItems(visibleNavItems, "main")}
              </div>
            )}

            {visibleOthersItems.length > 0 && (
              <div>
                <h2
                  className={`mb-4 text-xs uppercase flex leading-[20px] text-gray-400 ${
                    !isExpanded && !isHovered ? "lg:justify-center" : "justify-start"
                  }`}
                >
                  {isExpanded || isHovered || isMobileOpen ? (
                    "Khác"
                  ) : (
                    <HorizontaLDots />
                  )}
                </h2>
                {renderMenuItems(visibleOthersItems, "others")}
              </div>
            )}
          </div>
        </nav>
      </div>
    </aside>
  );
};

export default AppSidebar;
