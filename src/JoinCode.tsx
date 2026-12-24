import { QRCodeSVG } from 'qrcode.react';

export default function JoinCode({ code }: { code: string }) {
  const url = `${window.location.origin}/r/${code}`;
  return (
    <div className="join-code">
      <QRCodeSVG
        value={url}
        marginSize={2}
        title={`QR code to join game ${code}`}
      />
      <p>
        {window.location.host} <strong>{code}</strong>
      </p>
    </div>
  );
}
