import { redirect } from "next/navigation";
import { PROGRESS_REDIRECT_PATH } from "@/lib/legacyLinks";

export default function ProgressRedirectPage() {
  redirect(PROGRESS_REDIRECT_PATH);
}
