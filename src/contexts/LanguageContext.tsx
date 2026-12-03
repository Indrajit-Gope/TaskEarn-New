import React, { createContext, useContext, useEffect, useState } from 'react';
import { bn } from '../translations/bn';
import { en, type TranslationKeys } from '../translations/en';
import type { Language } from '../types';

const CATEGORY_BN: Record<string, { name: string; description: string }> = {
  'Social Media': {
    name: 'সোশ্যাল মিডিয়া',
    description: 'এনগেজমেন্ট, কমিউনিটি মডারেশন এবং ক্যাম্পেইন যাচাইকরণ কাজ',
  },
  'Data Entry': {
    name: 'ডেটা এন্ট্রি',
    description: 'সুগঠিত স্প্রেডশিট ফরম্যাটিং, ক্যাটালগিং এবং রেকর্ড যাচাইকরণ',
  },
  'Content Writing': {
    name: 'কনটেন্ট রাইটিং',
    description: 'পণ্যের বিবরণ, গাইড, সারসংক্ষেপ এবং স্থানীয় ভাষায় লেখা',
  },
  Surveys: {
    name: 'সার্ভে ও মতামত',
    description: 'যাচাইকৃত ব্যবহারকারীর মতামত, পণ্য অনুসন্ধান এবং বাজার জরিপ',
  },
  'Website Testing': {
    name: 'ওয়েবসাইট টেস্টিং',
    description: 'UX পর্যালোচনা, বাগ শনাক্তকরণ এবং ক্রস-ডিভাইস QA রিপোর্ট',
  },
  'Graphic Design': {
    name: 'গ্রাফিক ডিজাইন',
    description: 'সোশ্যাল ব্যানার, প্রেজেন্টেশন স্লাইড এবং লেআউট অ্যাসেট',
  },
  'Logo Design': {
    name: 'লোগো ডিজাইন',
    description: 'ব্র্যান্ড মার্ক, মনোগ্রাম এবং স্কেলেবল ভেক্টর আইডেন্টিটি',
  },
  'Video Editing': {
    name: 'ভিডিও এডিটিং',
    description: 'শর্ট-ফর্ম কাট, ক্যাপশন, অডিও পরিষ্কার ও প্রোডাক্ট রিল',
  },
  'AI Tasks': {
    name: 'AI টাস্ক',
    description: 'প্রম্পট মূল্যায়ন, ডেটাসেট লেবেলিং এবং আউটপুট মান যাচাই',
  },
  Research: {
    name: 'গবেষণা',
    description: 'লিড সংগ্রহ, প্রতিযোগী বিশ্লেষণ এবং উন্মুক্ত তথ্য সংকলন',
  },
  'Other Tasks': {
    name: 'অন্যান্য টাস্ক',
    description: 'কাস্টম মাইক্রো-প্রজেক্ট এবং বিশেষায়িত সহায়তা কাজ',
  },
};

const FAQ_BN: Record<string, { question: string; answer: string }> = {
  'FAQ-01': {
    question: 'TaskEarn কীভাবে ওয়ার্কারের আয় এবং প্ল্যাটফর্ম কমিশন হিসাব করে?',
    answer:
      'ক্লায়েন্ট টাস্ক প্রকাশ করলে ওয়ার্কারপ্রতি পুরস্কার তাদের ওয়ালেট বাজেট থেকে সংরক্ষিত হয়। আপনার জমাকৃত প্রমাণ অনুমোদিত হলে প্ল্যাটফর্ম কমিশন (ডিফল্ট ১০%, Owner কর্তৃক পরিবর্তনযোগ্য) কর্তন করে নিট আয় সরাসরি আপনার উপলব্ধ ব্যালেন্সে যোগ হয়।',
  },
  'FAQ-02': {
    question: 'ওয়ার্কার এবং ক্লায়েন্ট উভয়ের জন্য নিবন্ধন কি বিনামূল্যে?',
    answer: 'হ্যাঁ। ওয়ার্কার এবং ক্লায়েন্ট উভয়ের জন্যই TaskEarn-এ নিবন্ধন ফি ₹০।',
  },
  'FAQ-03': {
    question: 'সর্বনিম্ন উত্তোলন সীমা কত এবং পেআউট কীভাবে কাজ করে?',
    answer:
      'UPI বা ব্যাংক ট্রান্সফারের মাধ্যমে সর্বনিম্ন উত্তোলন পরিমাণ ₹৫০০ (ডিফল্ট)। উত্তোলনের অনুরোধগুলো অপেক্ষমাণ, পর্যালোচনাধীন, অনুমোদিত, প্রক্রিয়াধীন এবং পরিশোধিত ধাপের মধ্য দিয়ে পেমেন্ট রেফারেন্সসহ সম্পন্ন হয়।',
  },
  'FAQ-04': {
    question: 'ডেমো ওয়ালেট মোড বনাম রিয়েল পেমেন্ট গেটওয়ে মোড কী?',
    answer:
      'ডিফল্টভাবে TaskEarn ডেমো ওয়ালেট সক্রিয় এবং রিয়েল পেমেন্ট গেটওয়ে নিষ্ক্রিয় রেখে চলে যাতে আসল টাকা ছাড়া ক্লায়েন্ট বাজেট, টাস্ক সংরক্ষণ, অনুমোদন ও কমিশন বিভাজন নিরাপদে পরীক্ষা করা যায়। লাইভ Razorpay/UPI চালুর জন্য সার্ভার ক্রেডেনশিয়াল এবং Owner-এর অনুমোদন প্রয়োজন।',
  },
};

const STATUS_BN: Record<string, string> = {
  Draft: 'খসড়া',
  'Pending Approval': 'অনুমোদনের অপেক্ষায়',
  Published: 'প্রকাশিত',
  Active: 'সক্রিয়',
  Paused: 'বিরতি',
  Completed: 'সম্পন্ন',
  Rejected: 'প্রত্যাখ্যাত',
  Cancelled: 'বাতিল',
  Pending: 'অপেক্ষমাণ',
  Accepted: 'গৃহীত',
  Submitted: 'জমাকৃত',
  Approved: 'অনুমোদিত',
  'Under Review': 'পর্যালোচনাধীন',
  Processing: 'প্রক্রিয়াধীন',
  Paid: 'পরিশোধিত',
  Open: 'খোলা',
  'In Progress': 'চলমান',
  Resolved: 'সমাধানকৃত',
  Closed: 'বন্ধ',
  active: 'সক্রিয়',
  suspended: 'স্থগিত',
};

const ROLE_BN: Record<string, string> = {
  worker: 'ওয়ার্কার',
  client: 'ক্লায়েন্ট',
  admin: 'অ্যাডমিন',
  owner: 'Owner',
};

const EXACT_ERR_BN: Record<string, string> = {
  'Invalid email or password.': 'ভুল ইমেইল বা পাসওয়ার্ড।',
  'Your account has been suspended. Please contact support.': 'আপনার অ্যাকাউন্ট স্থগিত করা হয়েছে। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন।',
  'An account with this email already exists.': 'এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট রয়েছে।',
  'Please provide your email and password.': 'অনুগ্রহ করে আপনার ইমেইল এবং পাসওয়ার্ড দিন।',
  'Enter a valid full name, email, optional phone, and a password of at least 8 characters.':
    'বৈধ পূর্ণ নাম, ইমেইল, ঐচ্ছিক ফোন এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।',
  'Public registration cannot assign admin or owner roles.': 'পাবলিক রেজিস্ট্রেশনে অ্যাডমিন বা Owner ভূমিকা নির্বাচন করা যাবে না।',
  'Owner account has already been claimed. Please sign in.': 'Owner অ্যাকাউন্ট ইতিমধ্যে সেটআপ করা হয়েছে। অনুগ্রহ করে সাইন ইন করুন।',
  'Invalid server Owner setup passcode.': 'ভুল সার্ভার Owner সেটআপ পাসকোড।',
  'You have already applied to this task.': 'আপনি ইতিমধ্যে এই টাস্কে আবেদন করেছেন।',
  'You have already submitted proof for this task.': 'আপনি ইতিমধ্যে এই টাস্কের প্রমাণ জমা দিয়েছেন।',
  'Your application must be accepted by the client before submitting proof.':
    'প্রমাণ জমা দেওয়ার আগে ক্লায়েন্ট কর্তৃক আপনার আবেদন গৃহীত হতে হবে।',
  'Insufficient available balance for this withdrawal.': 'এই উত্তোলনের জন্য পর্যাপ্ত উপলব্ধ ব্যালেন্স নেই।',
  'Current password is incorrect.': 'বর্তমান পাসওয়ার্ডটি সঠিক নয়।',
  'New password must be at least 8 characters long.': 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।',
  'Please provide a valid name, email, subject, and message.': 'অনুগ্রহ করে বৈধ নাম, ইমেইল, বিষয় এবং বার্তা দিন।',
  'Subject and description are required.': 'বিষয় এবং বিবরণ আবশ্যক।',
  'All task fields including instructions, required proof, and deadline are required.':
    'নির্দেশনা, প্রয়োজনীয় প্রমাণ এবং শেষ তারিখসহ সব ঘর পূরণ করা আবশ্যক।',
  'Payment per worker must be at least ₹5.': 'প্রতি ওয়ার্কার পেমেন্ট কমপক্ষে ₹৫ হতে হবে।',
  'Reviews can only be posted for completed and approved task transactions.':
    'শুধুমাত্র সম্পন্ন এবং অনুমোদিত টাস্ক লেনদেনের জন্যই রিভিউ দেওয়া যাবে।',
  'You have already reviewed this user for this task.': 'আপনি ইতিমধ্যে এই টাস্কের জন্য এই ব্যবহারকারীকে রিভিউ দিয়েছেন।',
};

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: TranslationKeys;
  trCategoryName: (name: string) => string;
  trCategoryDesc: (name: string, fallback: string) => string;
  trFaq: (id: string, question: string, answer: string) => { question: string; answer: string };
  trStatus: (status: string) => string;
  trRole: (role: string) => string;
  trApiMessage: (message: string, fallback?: string) => string;
  trNotification: (title: string, message: string) => { title: string; message: string };
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('taskearn_lang');
    return saved === 'bn' ? 'bn' : 'en';
  });

  useEffect(() => {
    localStorage.setItem('taskearn_lang', language);
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = (lang: Language) => setLanguageState(lang);
  const toggleLanguage = () => setLanguageState((prev) => (prev === 'en' ? 'bn' : 'en'));
  const t = language === 'bn' ? bn : en;

  const trCategoryName = (name: string) => {
    if (language !== 'bn') return name;
    return CATEGORY_BN[name]?.name || name;
  };

  const trCategoryDesc = (name: string, fallback: string) => {
    if (language !== 'bn') return fallback;
    return CATEGORY_BN[name]?.description || fallback;
  };

  const trFaq = (id: string, question: string, answer: string) => {
    if (language !== 'bn') return { question, answer };
    return FAQ_BN[id] || { question, answer };
  };

  const trStatus = (status: string) => {
    if (language !== 'bn') return status;
    return STATUS_BN[status] || status;
  };

  const trRole = (role: string) => {
    if (language !== 'bn') return role;
    return ROLE_BN[role] || role;
  };

  const trApiMessage = (message: string, fallback?: string) => {
    if (language !== 'bn') return message || fallback || '';
    if (EXACT_ERR_BN[message]) return EXACT_ERR_BN[message];
    if (message.includes('Twilio SMS credentials')) {
      return 'মোবাইল OTP পাঠাতে সার্ভারে Twilio SMS ক্রেডেনশিয়াল (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) প্রয়োজন। অনুগ্রহ করে ইমেইল ও পাসওয়ার্ড দিয়ে সাইন ইন করুন।';
    }
    if (message.includes('SMTP credentials')) {
      return 'স্বয়ংক্রিয় ইমেইল পাঠাতে সার্ভারে SMTP ক্রেডেনশিয়াল (SMTP_HOST, SMTP_USER, SMTP_PASS) প্রয়োজন।';
    }
    if (message.includes('Real payment gateways are disabled')) {
      return 'রিয়েল পেমেন্ট গেটওয়ে নিষ্ক্রিয় রয়েছে। লাইভ পেমেন্টের জন্য Owner সেটিংস থেকে সক্রিয় করুন এবং সার্ভারে RAZORPAY কী সেট করুন।';
    }
    if (message.startsWith('Minimum withdrawal amount is')) {
      const amt = message.replace('Minimum withdrawal amount is', '').replace('.', '').trim();
      return `সর্বনিম্ন উত্তোলন পরিমাণ ${amt}।`;
    }
    if (message.startsWith('Insufficient wallet balance to reserve')) {
      return 'টাস্কের বাজেট সংরক্ষণ করার জন্য ক্লায়েন্ট ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই। আগে ডেমো তহবিল যোগ করুন।';
    }
    return fallback || message;
  };

  const trNotification = (title: string, message: string) => {
    if (language !== 'bn') return { title, message };
    const titleMap: Record<string, string> = {
      'Welcome to TaskEarn': 'TaskEarn-এ স্বাগতম',
      'New Referral Joined': 'নতুন রেফারেল যুক্ত হয়েছে',
      'New Task Application': 'নতুন টাস্ক আবেদন',
      'Application Accepted': 'আবেদন গৃহীত হয়েছে',
      'Application Rejected': 'আবেদন প্রত্যাখ্যাত হয়েছে',
      'Work Proof Submitted': 'কাজের প্রমাণ জমা হয়েছে',
      'Work Approved & Credited': 'কাজ অনুমোদিত ও আয় যুক্ত হয়েছে',
      'Submission Rejected': 'জমাকৃত কাজ প্রত্যাখ্যাত হয়েছে',
      'Referral Reward Credited': 'রেফারেল পুরস্কার যুক্ত হয়েছে',
      'Withdrawal Requested': 'উত্তোলনের অনুরোধ গৃহীত হয়েছে',
      'Support Ticket Update': 'সাপোর্ট টিকিট আপডেট',
      'Account Status Updated': 'অ্যাকাউন্ট স্ট্যাটাস হালনাগাদ',
    };
    let nextTitle = titleMap[title] || title;
    if (title.startsWith('Withdrawal ')) {
      const s = title.replace('Withdrawal ', '');
      nextTitle = `উত্তোলন: ${trStatus(s)}`;
    } else if (title.startsWith('Task ')) {
      const s = title.replace('Task ', '');
      nextTitle = `টাস্ক: ${trStatus(s)}`;
    }
    let nextMessage = message;
    if (message.includes('Your Worker account is active')) {
      nextMessage = 'আপনার ওয়ার্কার অ্যাকাউন্ট সক্রিয় হয়েছে। উন্মুক্ত টাস্ক ব্রাউজ করুন এবং প্রমাণ জমা দিয়ে আয় করুন।';
    } else if (message.includes('Your Client account is active')) {
      nextMessage = 'আপনার ক্লায়েন্ট অ্যাকাউন্ট সক্রিয় হয়েছে। ডেমো ওয়ালেট তহবিল যোগ করে প্রথম টাস্ক প্রকাশ করুন।';
    }
    return { title: nextTitle, message: nextMessage };
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        toggleLanguage,
        t,
        trCategoryName,
        trCategoryDesc,
        trFaq,
        trStatus,
        trRole,
        trApiMessage,
        trNotification,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
