import type { ReactNode } from 'react';

export const metadata = {
  title: 'Agente de IA · heysteff',
  description: 'Un agente de IA que contesta por WhatsApp, Instagram, Messenger, SMS y correo.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 640, margin: '48px auto', padding: '0 16px', lineHeight: 1.5 }}>
        {children}
      </body>
    </html>
  );
}
