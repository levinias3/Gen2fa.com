import { redirect } from "next/navigation";
import { isAdmin } from "@/src/lib/admin/auth";
import AdminCms from "./admin-cms";
import "./admin.css";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdmin())) redirect("/admin/login");
  return <AdminCms />;
}
