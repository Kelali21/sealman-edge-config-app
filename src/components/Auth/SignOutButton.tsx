import { useAuth } from "@/auth";
import { Button } from "@/components/ui/button";
import { revokeAssetSession } from "@/features/Extensions/outlets/assetSession";

export default function SignOutButton() {
  const auth = useAuth();

  // Revoke first so extension bundles stop being served; it never throws, so logout always proceeds.
  const signOut = async () => {
    await revokeAssetSession();
    await auth.signOut();
  };

  return (
    <Button variant="ghost" onClick={signOut} className="w-full justify-start rounded-none px-4 font-normal text-gray-700">
      Logout
    </Button>
  );
}
