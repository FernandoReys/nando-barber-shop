import Link from "next/link";

export function BrandMark() {
  return (
    <Link className="brand" href="/" aria-label="nando Barber Shop — início">
      <span className="brand__monogram" aria-hidden="true">
        E
      </span>
      <span className="brand__copy">
        <strong>BARBER SHOP</strong>
        <small>nando</small>
      </span>
    </Link>
  );
}
