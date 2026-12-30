import '@fontsource-variable/inter/index.css'
import './globals.css'
export const metadata = {
  title: 'Kontur · Buchhaltung',
  description: 'Persönliche Buchhaltung',
  robots: { index: false, follow: false },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  )
}
