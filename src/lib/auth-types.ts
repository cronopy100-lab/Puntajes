export type AppRole = "admin" | "user";

export type AppUser = {
  id: string;
  username: string;
  role: AppRole;
};
