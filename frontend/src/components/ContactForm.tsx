"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

export default function ContactForm() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmittedMsg("");

    setSubmitting(true);
    try {
      const res = await fetch("/contact-api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, message }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        const msg = data?.message || "ارسال پیام با خطا مواجه شد.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      setSubmittedMsg(data.message);
      toast.success(data.message);
      setName("");
      setPhone("");
      setMessage("");
    } catch {
      const msg = "خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-5">
      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {submittedMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
          <span>{submittedMsg}</span>
        </div>
      )}

      <div>
        <label
          htmlFor="name"
          className="mb-2 block text-xs font-bold text-[#3B0B14]"
        >
          نام و نام خانوادگی
        </label>
        <input
          id="name"
          name="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="نام شما"
          required
          className="w-full rounded-2xl px-4 py-3.5 text-xs outline-none transition bg-[#FAF5EE] border border-[#3B0B14]/15 focus:border-[#3B0B14]"
        />
      </div>

      <div>
        <label
          htmlFor="phone"
          className="mb-2 block text-xs font-bold text-[#3B0B14]"
        >
          شماره تماس
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="۰۹۱۲..."
          dir="rtl"
          required
          className="w-full rounded-2xl px-4 py-3.5 text-xs outline-none transition bg-[#FAF5EE] border border-[#3B0B14]/15 focus:border-[#3B0B14]"
        />
      </div>

      <div>
        <label
          htmlFor="message"
          className="mb-2 block text-xs font-bold text-[#3B0B14]"
        >
          پیام شما
        </label>
        <textarea
          id="message"
          name="message"
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="پیام خود را بنویسید..."
          required
          className="w-full resize-none rounded-2xl px-4 py-3.5 text-xs outline-none transition bg-[#FAF5EE] border border-[#3B0B14]/15 focus:border-[#3B0B14]"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-2xl px-6 py-4 text-xs font-black transition bg-[#3B0B14] text-white hover:bg-[#6E1226] disabled:opacity-70 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
      >
        {submitting && <Loader2 size={15} className="animate-spin" />}
        <span>{submitting ? "در حال ارسال..." : "ارسال پیام"}</span>
      </button>
    </form>
  );
}
