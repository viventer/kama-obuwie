import LoginForm from "@/components/admin/auth/LoginForm";
import { getActor } from "@/server/auth/actor";

export default async function Auth() {
  return <LoginForm isLoggedIn={(await getActor()) !== null} />;
}
