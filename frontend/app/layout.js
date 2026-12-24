import "./globals.css";
import { Geist } from "next/font/google";
import ThemeInitializer from "@/components/ThemeInitializer";
import { Toaster } from "sonner";

const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist-sans",
});

export const metadata = {
  title: "Triply — AI Trip Planner",
  description: "Thoughtful, personalized trip planning shaped around you.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={geist.variable}>
      <body>
        <ThemeInitializer />
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
