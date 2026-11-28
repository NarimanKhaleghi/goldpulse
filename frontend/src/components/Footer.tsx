import { AUTHOR_FA } from "../types";

export function Footer() {
  return (
    <footer className="footer">
      <span>
        توسعه داده شده با <span className="heart">❤</span> توسط <strong>{AUTHOR_FA}</strong>
      </span>
      <span className="muted small">قیمت‌ها فقط برای اطلاع است؛ مسئولیت معامله با پلتفرم‌ها با کاربر است.</span>
    </footer>
  );
}
