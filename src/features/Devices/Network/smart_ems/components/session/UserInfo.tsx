import { useGetUserInfo } from "../../hooks/useGetUserInfo";

export function UserInfo() {
  const { user } = useGetUserInfo();

  return (
    <>
      <div className="min-w-0">
        <p className="break-all font-bold">{user?.email}</p>
      </div>
    </>
  );
}
