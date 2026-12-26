"use client";

import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  Loader2,
  MapPin,
  PackageCheck,
  PlusCircle,
  ShoppingBag,
  Truck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import pb from "@/lib/pocketbase";
import { isValidIranNationalId } from "@/lib/utils";

const IRAN_PROVINCES_AND_CITIES: Record<string, string[]> = {
  "آذربایجان شرقی": [
    "تبریز",
    "مراغه",
    "مرند",
    "میانه",
    "اهر",
    "بناب",
    "سراب",
    "آذرشهر",
    "اسکو",
    "شبستر",
  ],
  "آذربایجان غربی": [
    "ارومیه",
    "خوی",
    "بوکان",
    "مهاباد",
    "میاندوآب",
    "سلماس",
    "پیرانشهر",
    "نقده",
    "سردشت",
  ],
  اردبیل: [
    "اردبیل",
    "پارس‌آباد",
    "مشگین‌شهر",
    "خلخال",
    "گرمی",
    "نمین",
    "بیله‌سوار",
    "سرعین",
  ],
  اصفهان: [
    "اصفهان",
    "کاشان",
    "خمینی‌شهر",
    "نجف‌آباد",
    "شاهین‌شهر",
    "شهرضا",
    "فولادشهر",
    "مبارکه",
    "لنجان",
    "آران و بیدگل",
    "نطنز",
  ],
  البرز: [
    "کرج",
    "فردیس",
    "کمال‌شهر",
    "نظرآباد",
    "محمدشهر",
    "ماهدشت",
    "هشتگرد",
    "طالقان",
    "اشتهارد",
  ],
  ایلام: [
    "ایلام",
    "ایوان",
    "دهلران",
    "آبدانان",
    "مهران",
    "دره‌شهر",
    "سرابله",
    "چرداول",
  ],
  بوشهر: [
    "بوشهر",
    "برازجان",
    "بندر گناوه",
    "بندر کنگان",
    "خورموج",
    "بندر جم",
    "بندر عسلویه",
    "بندر دیلم",
  ],
  تهران: [
    "تهران",
    "اسلامشهر",
    "شهریار",
    "قدس",
    "ملارد",
    "صالحیه",
    "پاکدشت",
    "قرچک",
    "ورامین",
    "گلستان",
    "ری",
    "دماوند",
    "پردیس",
    "رباط‌کریم",
    "فیروزکوه",
  ],
  "چهارمحال و بختیاری": [
    "شهرکرد",
    "بروجن",
    "لردگان",
    "فرخ‌شهر",
    "فارسان",
    "سامان",
    "هفشجان",
  ],
  "خراسان جنوبی": [
    "بیرجند",
    "قائن",
    "طبس",
    "فردوس",
    "نهبندان",
    "سرایان",
    "سربیشه",
    "بشرویه",
  ],
  "خراسان رضوی": [
    "مشهد",
    "نیشابور",
    "سبزوار",
    "تربت حیدریه",
    "کاشمر",
    "قوچان",
    "تربت جام",
    "تایباد",
    "چناران",
    "سرخس",
    "گناباد",
  ],
  "خراسان شمالی": [
    "بجنورد",
    "شیروان",
    "اسفراین",
    "آشخانه",
    "جاجرم",
    "گرمه",
    "فاروج",
  ],
  خوزستان: [
    "اهواز",
    "دزفول",
    "آبادان",
    "بندر ماهشهر",
    "خرمشهر",
    "اندیمشک",
    "ایذه",
    "بهبهان",
    "شوشتر",
    "مسجد سلیمان",
    "رامهرمز",
    "امیدیه",
  ],
  زنجان: ["زنجان", "ابهر", "خرمدره", "قیدار", "هیدج", "صائین‌قلعه", "آب‌بر"],
  سمنان: ["سمنان", "شاهرود", "دامغان", "گرمسار", "مهدی‌شهر", "ایوانکی", "سرخه"],
  "سیستان و بلوچستان": [
    "زاهدان",
    "زابل",
    "ایرانشهر",
    "چابهار",
    "سراوان",
    "خاش",
    "کنارک",
    "راسک",
  ],
  فارس: [
    "شیراز",
    "مرودشت",
    "جهرم",
    "فسا",
    "کازرون",
    "صدرا",
    "داراب",
    "فیروزآباد",
    "لار",
    "آباده",
    "نورآباد",
    "اقلید",
  ],
  قزوین: [
    "قزوین",
    "الوند",
    "محمدیه",
    "تاکستان",
    "آبیک",
    "بوئین‌زهرا",
    "اقبالیه",
  ],
  قم: ["قم", "قنوات", "جعفریه", "کهک", "دستجرد"],
  کردستان: [
    "سنندج",
    "سقز",
    "مریوان",
    "بانه",
    "قروه",
    "کامیاران",
    "بیجار",
    "دیواندره",
  ],
  کرمان: [
    "کرمان",
    "سیرجان",
    "رفسنجان",
    "جیرفت",
    "بم",
    "زرند",
    "کهنوج",
    "شهربابک",
    "بافت",
  ],
  کرمانشاه: [
    "کرمانشاه",
    "اسلام‌آباد غرب",
    "جوانرود",
    "کنگاور",
    "سرپل ذهاب",
    "سنقر",
    "هرسین",
    "صحنه",
    "پاوه",
  ],
  "کهگیلویه و بویراحمد": [
    "یاسوج",
    "دوگنبدان",
    "دهدشت",
    "لیکک",
    "سی‌سخت",
    "چرام",
  ],
  گلستان: [
    "گرگان",
    "گنبد کاووس",
    "علی‌آباد کتول",
    "بندر ترکمن",
    "آق‌قلا",
    "کلاله",
    "کردکوی",
    "آزادشهر",
    "مینودشت",
  ],
  گیلان: [
    "رشت",
    "بندر انزلی",
    "لاهیجان",
    "لنگرود",
    "هشتپر",
    "آستارا",
    "صومعه‌سرا",
    "آستانه اشرفیه",
    "رودسر",
    "فومن",
  ],
  لرستان: [
    "خرم‌آباد",
    "بروجرد",
    "دورود",
    "کوهدشت",
    "الیگودرز",
    "نورآباد",
    "ازنا",
    "الشتر",
    "پلدختر",
  ],
  مازندران: [
    "ساری",
    "بابل",
    "آمل",
    "قائم‌شهر",
    "بهشهر",
    "چالوس",
    "نکا",
    "بابلسر",
    "تنکابن",
    "نوشهر",
    "فریدونکنار",
    "رامسر",
  ],
  مرکزی: ["اراک", "ساوه", "خمین", "محلات", "دلیجان", "زرندیه", "شازند", "تفرش"],
  هرمزگان: [
    "بندرعباس",
    "میناب",
    "قشم",
    "کیش",
    "دهبارز",
    "بندر لنگه",
    "بندر خمیر",
    "پارسیان",
    "حاجی‌آباد",
  ],
  همدان: [
    "همدان",
    "ملایر",
    "نهاوند",
    "اسدآباد",
    "تویسرکان",
    "بهار",
    "کبودرآهنگ",
    "رزن",
  ],
  یزد: [
    "یزد",
    "میبد",
    "اردکان",
    "بافق",
    "مهریز",
    "ابرکوه",
    "شاهدیه",
    "تفت",
    "زارچ",
  ],
};

type Address = {
  id: string;
  user: string;
  title: string;
  recipientName: string;
  recipientPhone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
  isDefault: boolean;
  isActive: boolean;
};

type ShippingFormData = {
  fullName: string;
  phone: string;
  nationalId: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
};

const initialFormData: ShippingFormData = {
  fullName: "",
  phone: "",
  nationalId: "",
  province: "",
  city: "",
  postalCode: "",
  address: "",
};

const checkoutSteps = [
  { id: 1, title: "بررسی سبد خرید", icon: ShoppingBag },
  { id: 2, title: "اطلاعات ارسال", icon: MapPin },
  { id: 3, title: "نحوه پرداخت", icon: CreditCard },
  { id: 4, title: "پایان خرید", icon: PackageCheck },
];

const SHIPPING_INFO_KEY = "checkout_selected_shipping_info";

export default function ShippingPage() {
  const router = useRouter();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null,
  );
  const [formData, setFormData] = useState<ShippingFormData>(initialFormData);
  const [loading, setLoading] = useState(true);
  const [isNewAddressMode, setIsNewAddressMode] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // دریافت آدرس‌ها از پاکت‌بیس
  useEffect(() => {
    async function fetchUserAddresses() {
      try {
        setLoading(true);
        if (!pb.authStore.isValid || !pb.authStore.model) {
          router.replace("/login?redirect=%2Fcheckout%2Fshipping");
          return;
        }

        const userId = pb.authStore.model.id;
        const result = await pb.collection("addresses").getFullList<Address>({
          filter: `user = "${userId}" && isActive = true`,
          sort: "-isDefault,-created",
          requestKey: null,
        });

        setAddresses(result);

        if (result.length > 0) {
          const defaultAddr = result.find((a) => a.isDefault) || result[0];
          setSelectedAddressId(defaultAddr.id);
          const model = pb.authStore.model as Record<string, unknown> | null;
          setFormData({
            fullName: defaultAddr.recipientName || String(model?.name || ""),
            phone: defaultAddr.recipientPhone || String(model?.phone || ""),
            nationalId: String(model?.nationalId || ""),
            province: defaultAddr.province || "",
            city: defaultAddr.city || "",
            postalCode: defaultAddr.postalCode || "",
            address: defaultAddr.address || "",
          });
        } else {
          const model = pb.authStore.model as Record<string, unknown> | null;
          setFormData((prev) => ({
            ...prev,
            fullName: prev.fullName || String(model?.name || ""),
            phone: prev.phone || String(model?.phone || ""),
            nationalId: prev.nationalId || String(model?.nationalId || ""),
          }));
          setIsNewAddressMode(true);
        }
      } catch (err) {
        console.error("خطا در بارگذاری آدرس‌ها:", err);
        toast.error("دریافت آدرس‌ها با خطا مواجه شد.");
      } finally {
        setLoading(false);
      }
    }

    fetchUserAddresses();
  }, [router]);

  const availableCities = useMemo(() => {
    if (!formData.province) return [];
    return IRAN_PROVINCES_AND_CITIES[formData.province] ?? [];
  }, [formData.province]);

  const handleSelectAddress = (address: Address) => {
    setSelectedAddressId(address.id);
    setIsNewAddressMode(false);
    const model = pb.authStore.model as Record<string, unknown> | null;
    setFormData((prev) => ({
      fullName: address.recipientName || String(model?.name || ""),
      phone: address.recipientPhone || String(model?.phone || ""),
      nationalId: prev.nationalId || String(model?.nationalId || ""),
      province: address.province || "",
      city: address.city || "",
      postalCode: address.postalCode || "",
      address: address.address || "",
    }));
    setErrorMessage("");
  };

  const handleEnableNewAddress = () => {
    setSelectedAddressId(null);
    setIsNewAddressMode(true);
    setFormData(initialFormData);
    setErrorMessage("");
  };

  const handleInputChange = (field: keyof ShippingFormData, value: string) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === "province") updated.city = "";
      return updated;
    });
    if (errorMessage) setErrorMessage("");
  };

  const validateForm = (): boolean => {
    if (
      !formData.fullName.trim() ||
      !formData.phone.trim() ||
      !formData.nationalId.trim() ||
      !formData.postalCode.trim() ||
      !formData.province.trim() ||
      !formData.city.trim() ||
      !formData.address.trim()
    ) {
      setErrorMessage(
        "لطفاً تمامی فیلدهای ضروری شامل کد ملی و کد پستی را تکمیل کنید.",
      );
      return false;
    }

    const cleanPhone = formData.phone.replace(/\D/g, "");
    if (cleanPhone.length !== 11 || !cleanPhone.startsWith("09")) {
      setErrorMessage("شماره موبایل باید ۱۱ رقمی و با 09 شروع شود.");
      return false;
    }

    const cleanNationalId = formData.nationalId.replace(/\D/g, "");
    if (!isValidIranNationalId(cleanNationalId)) {
      setErrorMessage(
        "کد ملی واردشده معتبر نیست (لطفاً کد ملی ۱۰ رقمی صحیح را وارد کنید).",
      );
      return false;
    }

    const cleanPostalCode = formData.postalCode.replace(/\D/g, "");
    if (cleanPostalCode.length !== 10) {
      setErrorMessage(
        "کد پستی باید دقیقاً ۱۰ رقم باشد (برای ارسال بیمه‌شده الزامی است).",
      );
      return false;
    }

    setErrorMessage("");
    return true;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!validateForm()) return;

    try {
      let effectiveAddressId = selectedAddressId;

      if (isNewAddressMode && pb.authStore.model) {
        const userId = pb.authStore.model.id;
        const newAddressData = {
          user: userId,
          title: "آدرس ثبت‌شده در سفارش",
          recipientName: formData.fullName.trim(),
          recipientPhone: formData.phone.trim(),
          province: formData.province.trim(),
          city: formData.city.trim(),
          postalCode: formData.postalCode.trim(),
          address: formData.address.trim(),
          isDefault: addresses.length === 0,
          isActive: true,
        };

        const created = await pb
          .collection("addresses")
          .create<Address>(newAddressData);
        effectiveAddressId = created.id;
        setSelectedAddressId(created.id);
      }

      localStorage.setItem(
        SHIPPING_INFO_KEY,
        JSON.stringify({
          ...formData,
          id: effectiveAddressId || undefined,
        }),
      );
      router.push("/checkout/payment");
    } catch (err) {
      console.error("خطا در ثبت آدرس سفارش:", err);
      toast.error("ثبت اطلاعات ارسال با خطا مواجه شد.");
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center pt-36 bg-[#FAF5EE]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={32} className="animate-spin text-[#6E1226]" />
          <p className="text-sm font-bold text-[#6E3A44]">
            در حال بارگذاری اطلاعات ارسال...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen pb-20 pt-32 lg:pt-40 bg-[#FAF5EE] text-[#3B0B14] font-sans"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* مراحل خرید (Roadmap) */}
        <section className="mb-8 overflow-hidden rounded-3xl border border-[#3B0B14]/15 bg-white p-4 shadow-xs sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-black sm:text-lg text-[#3B0B14]">
                تکمیل فرآیند خرید
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#6E3A44]">
                مرحله دوم: نشانی و اطلاعات تحویل سفارش.
              </p>
            </div>
            <span className="rounded-full bg-[#3B0B14]/5 px-3.5 py-1 text-xs font-bold text-[#6E1226]">
              مرحله ۲ از ۴
            </span>
          </div>

          <div className="relative">
            <div className="absolute left-[12%] right-[12%] top-5 hidden h-0.5 bg-[#3B0B14]/15 sm:block" />
            <div className="relative grid grid-cols-4 gap-2">
              {checkoutSteps.map((step) => {
                const Icon = step.icon;
                const isCompleted = step.id < 2;
                const isActive = step.id === 2;

                return (
                  <div
                    key={step.id}
                    className="flex min-w-0 flex-col items-center text-center"
                  >
                    <div
                      className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all sm:h-11 sm:w-11 ${
                        isCompleted || isActive
                          ? "bg-[#3B0B14] border-[#3B0B14] text-white shadow-md"
                          : "bg-white border-[#3B0B14]/20 text-[#6E3A44]"
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <Icon size={17} />
                      )}
                    </div>
                    <span
                      className={`mt-2 max-w-20 text-[10px] font-bold leading-4 sm:max-w-none sm:text-xs ${
                        isActive ? "text-[#6E1226]" : "text-[#6E3A44]"
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <section className="rounded-3xl border border-[#3B0B14]/15 bg-white p-5 shadow-xs sm:p-7 lg:col-span-2">
            <div className="mb-7 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#3B0B14]/5 text-[#6E1226]">
                <MapPin size={21} />
              </div>
              <div>
                <h2 className="text-lg font-black text-[#3B0B14]">
                  انتخاب آدرس ارسال
                </h2>
                <p className="mt-1 text-xs text-[#6E3A44]">
                  از بین آدرس‌های ذخیره‌شده انتخاب کنید یا آدرس جدید وارد نمایید.
                </p>
              </div>
            </div>

            {/* لیست آدرس‌های ثبت‌شده کاربر در پاکت‌بیس */}
            {addresses.length > 0 && (
              <div className="mb-6 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#3B0B14]">
                    آدرس‌های ثبت‌ شده شما
                  </h3>
                  <button
                    type="button"
                    onClick={handleEnableNewAddress}
                    className="inline-flex items-center gap-1 rounded-2xl border border-[#3B0B14]/15 px-4 py-2 text-xs font-bold transition hover:bg-[#FAF5EE] bg-[#3B0B14]/5 text-[#3B0B14] cursor-pointer"
                  >
                    <PlusCircle size={15} />
                    افزودن آدرس جدید
                  </button>
                </div>

                <div className="space-y-3">
                  {addresses.map((address) => (
                    <button
                      key={address.id}
                      type="button"
                      onClick={() => handleSelectAddress(address)}
                      className={`block w-full rounded-2xl border p-4 text-right transition cursor-pointer ${
                        selectedAddressId === address.id && !isNewAddressMode
                          ? "border-[#3B0B14] bg-[#3B0B14]/5 shadow-xs font-bold"
                          : "border-[#3B0B14]/15 bg-white hover:border-[#3B0B14]/30 text-[#6E3A44]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <h4 className="text-sm font-black text-[#3B0B14]">
                            {address.title || "آدرس"}
                          </h4>
                          <p className="mt-2 text-xs sm:text-sm text-[#6E3A44]">
                            گیرنده: {address.recipientName} | تلفن:{" "}
                            {address.recipientPhone}
                          </p>
                          <p className="mt-1 text-xs leading-6 sm:text-sm text-[#3B0B14]">
                            {address.province}، {address.city}،{" "}
                            {address.address}
                          </p>
                          {address.postalCode && (
                            <p className="mt-1 text-xs text-[#6E3A44]">
                              کد پستی: {address.postalCode}
                            </p>
                          )}
                        </div>
                        {address.isDefault && (
                          <span className="shrink-0 rounded-full bg-[#6E1226]/10 px-3 py-1 text-xs font-bold text-[#6E1226]">
                            پیش‌فرض
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* فرم مشخصات یا ورود آدرس جدید */}
            <form onSubmit={handleSubmit} className="space-y-5 pt-2">
              {isNewAddressMode && (
                <div className="mb-4 rounded-2xl bg-[#6E1226]/10 border border-[#6E1226]/20 p-3 text-xs font-bold text-[#6E1226]">
                  در حال ثبت اطلاعات آدرس جدید برای این سفارش هستید:
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-xs font-bold text-[#3B0B14]">
                    نام و نام خانوادگی تحویل‌گیرنده{" "}
                    <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="text"
                    required
                    value={formData.fullName}
                    onChange={(e) =>
                      handleInputChange("fullName", e.target.value)
                    }
                    placeholder="مثلاً رضا محمدی"
                    className="w-full rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-4 py-3.5 text-xs text-[#3B0B14] outline-none transition focus:border-[#3B0B14]"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-bold text-[#3B0B14]">
                    شماره موبایل <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={11}
                    inputMode="numeric"
                    dir="ltr"
                    value={formData.phone}
                    onChange={(e) =>
                      handleInputChange(
                        "phone",
                        e.target.value.replace(/\D/g, "").slice(0, 11),
                      )
                    }
                    placeholder="09123456789"
                    className="w-full rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-4 py-3.5 text-right text-xs text-[#3B0B14] outline-none transition focus:border-[#3B0B14] font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-xs font-bold text-[#3B0B14]">
                    استان <span className="text-red-500">*</span>
                  </span>
                  <select
                    required
                    value={formData.province}
                    onChange={(e) =>
                      handleInputChange("province", e.target.value)
                    }
                    className="w-full rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-4 py-3.5 text-xs text-[#3B0B14] outline-none transition focus:border-[#3B0B14] cursor-pointer"
                  >
                    <option value="">-- انتخاب استان --</option>
                    {Object.keys(IRAN_PROVINCES_AND_CITIES).map((province) => (
                      <option key={province} value={province}>
                        {province}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-bold text-[#3B0B14]">
                    شهر / شهرستان <span className="text-red-500">*</span>
                  </span>
                  <select
                    required
                    disabled={!formData.province}
                    value={formData.city}
                    onChange={(e) => handleInputChange("city", e.target.value)}
                    className="w-full cursor-pointer rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-4 py-3.5 text-xs text-[#3B0B14] outline-none transition focus:border-[#3B0B14] disabled:cursor-not-allowed disabled:bg-gray-100"
                  >
                    <option value="">
                      {formData.province
                        ? "-- انتخاب شهر --"
                        : "-- ابتدا استان را انتخاب کنید --"}
                    </option>
                    {availableCities.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-xs font-bold text-[#3B0B14]">
                    کد ملی (۱۰ رقم) <span className="text-rose-600">*</span>
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    dir="ltr"
                    required
                    value={formData.nationalId}
                    onChange={(e) =>
                      handleInputChange(
                        "nationalId",
                        e.target.value.replace(/\D/g, "").slice(0, 10),
                      )
                    }
                    placeholder="0012345678"
                    className="w-full rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-4 py-3.5 text-right text-xs text-[#3B0B14] outline-none transition focus:border-[#3B0B14] font-mono"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-bold text-[#3B0B14]">
                    کد پستی (۱۰ رقم) <span className="text-rose-600">*</span>
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    dir="ltr"
                    required
                    value={formData.postalCode}
                    onChange={(e) =>
                      handleInputChange(
                        "postalCode",
                        e.target.value.replace(/\D/g, "").slice(0, 10),
                      )
                    }
                    placeholder="1415563111"
                    className="w-full rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-4 py-3.5 text-right text-xs text-[#3B0B14] outline-none transition focus:border-[#3B0B14] font-mono"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-2 block text-xs font-bold text-[#3B0B14]">
                  نشانی کامل پستی <span className="text-red-500">*</span>
                </span>
                <textarea
                  rows={3}
                  required
                  value={formData.address}
                  onChange={(e) => handleInputChange("address", e.target.value)}
                  placeholder="خیابان اصلی، کوچه، پلاک، واحد..."
                  className="w-full resize-none rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-4 py-3 text-xs leading-7 text-[#3B0B14] outline-none transition focus:border-[#3B0B14]"
                />
              </label>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-500/30 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
                >
                  {errorMessage}
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-[#3B0B14]/15 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <Link
                  href="/cart"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#3B0B14]/15 bg-white px-5 py-3 text-xs font-bold text-[#3B0B14] transition hover:bg-[#FAF5EE]"
                >
                  <ArrowRight size={16} />
                  بازگشت به سبد خرید
                </Link>

                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#3B0B14] px-6 py-3.5 text-xs font-black text-white transition hover:bg-[#6E1226] shadow-sm"
                >
                  ادامه به مرحله پرداخت
                  <ChevronLeft size={16} />
                </button>
              </div>
            </form>
          </section>

          <aside className="space-y-4">
            <section className="rounded-3xl border border-[#3B0B14]/15 bg-white p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#3B0B14]/5 text-[#6E1226]">
                  <Truck size={19} />
                </div>
                <div>
                  <h2 className="text-sm font-black sm:text-base text-[#3B0B14]">
                    ارسال بیمه‌شده و امن
                  </h2>
                  <p className="mt-2 text-xs leading-6 text-[#6E3A44]">
                    تمامی مرسولات طلا و زیورآلات با بسته‌بندی امن و بیمه کامل
                    پستی تا لحظه تحویل به شما ارسال خواهند شد.
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-[#3B0B14]/15 bg-white p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#3B0B14]/5 text-[#6E1226]">
                  <UserRound size={19} />
                </div>
                <div>
                  <h2 className="text-sm font-black sm:text-base text-[#3B0B14]">
                    مشخصات گیرنده
                  </h2>
                  <p className="mt-2 text-xs leading-6 text-[#6E3A44]">
                    ارائه کارت شناسایی معتبر شخص تحویل‌گیرنده هنگام دریافت سفارش
                    الزامی است.
                  </p>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
