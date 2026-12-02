import StaffPayrollView from "@/components/employee/StaffPayrollView";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Bảng lương của tôi | Bún Đậu Chú Béo",
};

export default function PayrollPage() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Bảng lương của tôi" />
      <StaffPayrollView />
    </div>
  );
}

