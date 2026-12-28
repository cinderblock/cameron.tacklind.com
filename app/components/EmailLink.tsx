import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

const EMAIL = "cameron@tacklind.com";

/** The address as a link, with a copy button for anyone without an email app set up. */
export function EmailLink() {
  const address = useRef<HTMLAnchorElement>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(""), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setStatus("Copied");
    } catch {
      // The browser refused: leave the address selected, ready to copy by hand.
      window.getSelection()?.selectAllChildren(address.current!);
      setStatus("Selected, ready to copy");
    }
  };

  return (
    <div className="email">
      <a ref={address} href={`mailto:${EMAIL}`}>
        {EMAIL}
      </a>
      <button type="button" aria-label="Copy email address" onClick={copy}>
        {status === "Copied" ? (
          <Check size={18} aria-hidden="true" />
        ) : (
          <Copy size={18} aria-hidden="true" />
        )}
      </button>
      <span className="email-status" role="status">
        {status}
      </span>
    </div>
  );
}
