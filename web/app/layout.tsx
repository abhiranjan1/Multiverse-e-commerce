import "./globals.css";
import Header from "../components/Header";
import Footer from "../components/Footer";
import SessionSync from "../components/SessionSync";

export const metadata = {
  title: "Multiverse — Multi-vendor Marketplace",
  description: "Shop from hundreds of independent vendors in one place.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <SessionSync />
        <Header />
        <div style={{ minHeight: "70vh" }}>{children}</div>
        <Footer />
      </body>
    </html>
  );
}
