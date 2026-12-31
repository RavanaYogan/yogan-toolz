import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Manage people",
  robots: { index: false, follow: false },
};

export default function PeopleLayout({ children }: { children: React.ReactNode }) {
  return children;
}
