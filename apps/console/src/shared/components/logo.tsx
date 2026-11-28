interface LogoProps {
  size?: number;
  className?: string;
  color?: string;
  animate?: boolean;
  speed?: number;
}

/** InteraOne's circle and wave mark, shared with the marketing website. */
const Logo = ({ size = 40, className, color = "var(--brand)" }: LogoProps) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 200 200"
    width={size}
    height={size}
    className={className}
    aria-label="InteraOne"
    role="img"
    style={{ display: "block" }}
  >
    <circle cx="100" cy="100" r="98" fill={color} />
    <path
      d="M37 100c14-30 28-30 42 0s28 30 42 0 28-30 42 0"
      fill="none"
      stroke="#fff"
      strokeWidth="16"
      strokeLinecap="round"
    />
  </svg>
);

export default Logo;
