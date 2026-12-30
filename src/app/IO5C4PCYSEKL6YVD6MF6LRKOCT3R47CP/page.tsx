import { redirect } from "next/navigation";
import { isAdmin } from "@/src/lib/admin/auth";
import AdminCms from "./admin-cms";
import "./admin.css";

export const dynamic = "force-dynamic";

const SECRET = "IO5C4PCYSEKL6YVD6MF6LRKOCT3R47CP";

export default async function SecretAdminPage() {
  if (!(await isAdmin())) redirect(`/${SECRET}/login`);
  return <AdminCms />;
}
