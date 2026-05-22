import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "War Zone: Survival - 3D FPS",
  description: "Intense 3D first-person shooter! Buy weapons, upgrade skills, fight waves of enemies.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
