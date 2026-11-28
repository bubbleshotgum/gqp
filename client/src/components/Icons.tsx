import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { title?: string };

function Base({ title, children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={20}
      height={20}
      role="img"
      aria-label={title}
      {...props}
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

export function MicIcon(props: IconProps) {
  return (
    <Base title="Микрофон включен" {...props}>
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.5V21" />
      <path d="M8.5 21h7" />
    </Base>
  );
}

export function MicOffIcon(props: IconProps) {
  return (
    <Base title="Микрофон выключен" {...props}>
      <path d="M15 5.2V5.5a3 3 0 0 1-4.6 2.5" />
      <path d="M9 9.2v1.3a3 3 0 0 0 4.6 2.5" />
      <path d="M5.5 11a6.5 6.5 0 0 0 9.9 5.6" />
      <path d="M18.5 11v-.5" />
      <path d="M12 17.5V21" />
      <path d="M8.5 21h7" />
      <line x1="3.5" y1="3.5" x2="20.5" y2="20.5" />
    </Base>
  );
}

export function VideoIcon(props: IconProps) {
  return (
    <Base title="Камера включена" {...props}>
      <rect x="2.5" y="6" width="12.5" height="12" rx="2" />
      <path d="M15 10.8 21 7.4v9.2L15 13.2z" />
    </Base>
  );
}

export function VideoOffIcon(props: IconProps) {
  return (
    <Base title="Камера выключена" {...props}>
      <path d="M15 10.5 21 7.4v9.2l-6-3.3" />
      <path d="M13 6H4.5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2H13a2 2 0 0 0 2-2v-3.5" />
      <line x1="3.5" y1="3.5" x2="20.5" y2="20.5" />
    </Base>
  );
}

export function PhoneOffIcon(props: IconProps) {
  return (
    <Base title="Завершить консультацию" {...props}>
      <path d="M10.4 4.2 8.9 8.3a1.2 1.2 0 0 1-.5.6l-2.2 1.3a1.2 1.2 0 0 0-.4 1.7l.7 1.1" />
      <path d="M9.6 15.2a12 12 0 0 0 2.7 2.2l1.2-.9a1.2 1.2 0 0 1 1.3-.1l2.9 1.6a1.2 1.2 0 0 1 .6 1v1.6" />
      <path d="M21.6 16.9A13 13 0 0 1 18 18.4" />
      <path d="M6.9 3.6A13 13 0 0 0 3.3 7.7" />
      <line x1="3.5" y1="3.5" x2="20.5" y2="20.5" />
    </Base>
  );
}

export function SendIcon(props: IconProps) {
  return (
    <Base title="Отправить" {...props}>
      <path d="M20.5 3.5 10.8 13.2" />
      <path d="M20.5 3.5 14.4 20.5l-3.6-7.3-7.3-3.6z" />
    </Base>
  );
}
