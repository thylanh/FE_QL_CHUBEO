import BranchManagement from "@/components/branch/BranchManagement";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Quản lý Chi Nhánh | Bún Đậu Chú Béo",
};

export default function BranchesPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Quản lý Hồ sơ & Chi Nhánh" />
      <BranchManagement />
    </div>
  );
}

