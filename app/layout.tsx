import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "./contexts/ThemeContext";

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

export const metadata: Metadata = {
	title: "Baby Cursor - AI Code Editor",
	description:
		"AI-powered code editor with real-time suggestions and diff viewing",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en">
			<body
				className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
			>
				<ThemeProvider>
					<NuqsAdapter>
						<SidebarProvider>
							<AppSidebar />
							<SidebarInset>{children}</SidebarInset>
						</SidebarProvider>
					</NuqsAdapter>
				</ThemeProvider>
				<Toaster position="top-right" richColors />
				<Script
					src="https://scripts.simpleanalyticscdn.com/latest.js"
					data-collect-dnt="true"
					strategy="afterInteractive"
				/>
			</body>
		</html>
	);
}
