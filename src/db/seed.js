import { fileURLToPath } from "node:url";
import path from "node:path";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { Offering } from "../models/Offering.js";
import { Lesson } from "../models/Lesson.js";
import { Review } from "../models/Review.js";
import { Subject } from "../models/Subject.js";
import { SiteContent } from "../models/SiteContent.js";

const img = (id, w = 800) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

export const SUBJECTS = [
  {
    name: "Mathematics",
    description: "From algebra basics to calculus and competition prep.",
    image: img("photo-1509228468518-180dd4864904"),
  },
  {
    name: "Programming",
    description: "Practical coding, web development, and computer science.",
    image: img("photo-1461749280684-dccba630e2f6"),
  },
  {
    name: "Science",
    description: "Physics, chemistry, and biology made clear and memorable.",
    image: img("photo-1532094349884-543bc11b234d"),
  },
  {
    name: "Languages",
    description: "Conversation-first Spanish, French, and English coaching.",
    image: img("photo-1456513080510-7bf3a84b82f8"),
  },
  {
    name: "Music",
    description: "Piano, guitar, music theory, and vocal technique.",
    image: img("photo-1511671782779-c97d3d27a1d4"),
  },
  {
    name: "Art & Design",
    description: "Drawing, portfolio building, and digital design foundations.",
    image: img("photo-1513364776144-60967b0f800f"),
  },
];

const TUTORS = [
  {
    key: "amara",
    name: "Amara Okafor",
    email: "amara.okafor@tutorloop.dev",
    image: img("photo-1531123897727-8f129e1688ce", 400),
    headline: "Mathematics & Physics tutor · 7 years teaching",
    bio: "I break down hard concepts into small, intuitive steps and build confidence through real problem solving.",
    plan: "premium",
  },
  {
    key: "daniel",
    name: "Daniel Reyes",
    email: "daniel.reyes@tutorloop.dev",
    image: img("photo-1506794778202-cad84cf45f1d", 400),
    headline: "Full-stack engineer & programming mentor",
    bio: "Learn by shipping real projects — from your first line of JavaScript to deploying production apps.",
    plan: "premium",
  },
  {
    key: "priya",
    name: "Priya Nair",
    email: "priya.nair@tutorloop.dev",
    image: img("photo-1534528741775-53994a69daeb", 400),
    headline: "Spanish & English conversation coach",
    bio: "Supportive, conversation-led lessons that get you speaking from day one.",
    plan: "free",
  },
  {
    key: "marcus",
    name: "Marcus Chen",
    email: "marcus.chen@tutorloop.dev",
    image: img("photo-1500648767791-00dcc994a43e", 400),
    headline: "Calculus, statistics & exam preparation",
    bio: "Structured lessons with practice sets and clear feedback on every step.",
    plan: "premium",
  },
  {
    key: "sofia",
    name: "Sofia Lindqvist",
    email: "sofia.lindqvist@tutorloop.dev",
    image: img("photo-1494790108377-be9c29b29330", 400),
    headline: "Pianist & music theory instructor",
    bio: "Classical technique meets modern songs, tailored to how you learn best.",
    plan: "free",
  },
  {
    key: "ethan",
    name: "Ethan Brooks",
    email: "ethan.brooks@tutorloop.dev",
    image: img("photo-1507003211169-0a1dd7228f2d", 400),
    headline: "Chemistry & biology tutor",
    bio: "Lab-tested explanations and visual models that make science stick.",
    plan: "free",
  },
  {
    key: "nadia",
    name: "Nadia Haddad",
    email: "nadia.haddad@tutorloop.dev",
    image: img("photo-1544005313-94ddf0286df2", 400),
    headline: "Illustrator & portfolio mentor",
    bio: "Build strong fundamentals and a portfolio that reflects your own voice.",
    plan: "premium",
  },
  {
    key: "olivia",
    name: "Olivia Bennett",
    email: "olivia.bennett@tutorloop.dev",
    image: img("photo-1517841905240-472988babdf9", 400),
    headline: "French tutor & conversation partner",
    bio: "Relaxed, practical French for travel, study, and everyday conversation.",
    plan: "free",
  },
];

const STUDENTS = [
  {
    key: "jordan",
    name: "Jordan Ellis",
    email: "jordan.ellis@tutorloop.dev",
    image: img("photo-1504257432389-52343af06ae3", 200),
  },
  {
    key: "maya",
    name: "Maya Patel",
    email: "maya.patel@tutorloop.dev",
    image: img("photo-1524504388940-b1c1722653e1", 200),
  },
  {
    key: "liam",
    name: "Liam Foster",
    email: "liam.foster@tutorloop.dev",
    image: img("photo-1519085360753-af0119f7cbe7", 200),
  },
  {
    key: "chloe",
    name: "Chloe Martin",
    email: "chloe.martin@tutorloop.dev",
    image: img("photo-1488426862026-3ee34a7d66df", 200),
  },
  {
    key: "noah",
    name: "Noah Kim",
    email: "noah.kim@tutorloop.dev",
    image: img("photo-1508214751196-bcfd4ca60f91", 200),
  },
];

const OFFERINGS = [
  {
    key: "calc-1",
    tutor: "amara",
    title: "Calculus I: Limits, Derivatives & Intuition",
    subject: "Mathematics",
    level: "intermediate",
    description:
      "Understand what derivatives really mean, work through exam-style problems, and build a repeatable problem-solving method.",
    hourlyRateCents: 4200,
    mode: "online",
    images: [img("photo-1509228468518-180dd4864904")],
  },
  {
    key: "physics-1",
    tutor: "amara",
    title: "Physics Foundations for High School",
    subject: "Science",
    level: "beginner",
    description:
      "Mechanics, energy, and waves explained with diagrams and hands-on examples that connect to everyday life.",
    hourlyRateCents: 3800,
    mode: "online",
    images: [img("photo-1532094349884-543bc11b234d")],
  },
  {
    key: "web-1",
    tutor: "daniel",
    title: "Build & Deploy Your First Web App",
    subject: "Programming",
    level: "beginner",
    description:
      "A project-based introduction to HTML, CSS, JavaScript, and React. Leave each session with working code.",
    hourlyRateCents: 5500,
    mode: "online",
    images: [img("photo-1461749280684-dccba630e2f6")],
  },
  {
    key: "python-1",
    tutor: "daniel",
    title: "Python for Data & Automation",
    subject: "Programming",
    level: "intermediate",
    description:
      "Write practical scripts, clean real datasets, and automate the repetitive tasks that slow you down.",
    hourlyRateCents: 6000,
    mode: "online",
    images: [img("photo-1516321318423-f06f85e504b3")],
  },
  {
    key: "spanish-1",
    tutor: "priya",
    title: "Conversational Spanish for Beginners",
    subject: "Languages",
    level: "beginner",
    description:
      "Speak from the first lesson with practical phrases, gentle correction, and real conversation practice.",
    hourlyRateCents: 2800,
    mode: "online",
    images: [img("photo-1456513080510-7bf3a84b82f8")],
  },
  {
    key: "stats-1",
    tutor: "marcus",
    title: "AP Statistics & Data Literacy",
    subject: "Mathematics",
    level: "advanced",
    description:
      "Master probability, inference, and interpreting data with focused drills and mock exam reviews.",
    hourlyRateCents: 4800,
    mode: "in-person",
    location: "Boston, MA",
    images: [img("photo-1509062522246-3755977927d7")],
  },
  {
    key: "piano-1",
    tutor: "sofia",
    title: "Piano Lessons for Absolute Beginners",
    subject: "Music",
    level: "beginner",
    description:
      "Read music, play the songs you love, and build a relaxed daily practice routine that actually lasts.",
    hourlyRateCents: 3500,
    mode: "online",
    images: [img("photo-1511671782779-c97d3d27a1d4")],
  },
  {
    key: "chem-1",
    tutor: "ethan",
    title: "Chemistry: Reactions & Problem Solving",
    subject: "Science",
    level: "intermediate",
    description:
      "Stoichiometry, bonding, and equilibrium taught with clear visuals and plenty of guided practice.",
    hourlyRateCents: 3600,
    mode: "online",
    images: [img("photo-1532094349884-543bc11b234d")],
  },
  {
    key: "drawing-1",
    tutor: "nadia",
    title: "Drawing Fundamentals & Sketchbook Practice",
    subject: "Art & Design",
    level: "all-levels",
    description:
      "Perspective, form, and composition through weekly exercises and constructive critique.",
    hourlyRateCents: 4000,
    mode: "online",
    images: [img("photo-1513364776144-60967b0f800f")],
  },
  {
    key: "french-1",
    tutor: "olivia",
    title: "Everyday French Conversation",
    subject: "Languages",
    level: "all-levels",
    description:
      "Build fluency through real dialogues, pronunciation coaching, and culture-rich topics.",
    hourlyRateCents: 3200,
    mode: "online",
    images: [img("photo-1524178232363-1fb2b075b655")],
  },
  {
    key: "algebra-1",
    tutor: "marcus",
    title: "Algebra II Without the Guesswork",
    subject: "Mathematics",
    level: "intermediate",
    description:
      "Functions, polynomials, and logarithms broken into clear, confidence-building steps.",
    hourlyRateCents: 3900,
    mode: "online",
    images: [img("photo-1497633762265-9d179a990aa6")],
  },
  {
    key: "portfolio-1",
    tutor: "nadia",
    title: "Design Portfolio Review & Critique",
    subject: "Art & Design",
    level: "advanced",
    description:
      "Present your work with intention, refine case studies, and prepare for creative applications.",
    hourlyRateCents: 6500,
    mode: "online",
    images: [img("photo-1513364776144-60967b0f800f")],
  },
];

const REVIEWS = [
  {
    offering: "calc-1",
    student: "jordan",
    rating: 5,
    comment:
      "Amara finally made limits click. I went from dreading my quizzes to explaining the concepts to my classmates.",
  },
  {
    offering: "web-1",
    student: "maya",
    rating: 5,
    comment:
      "Daniel is incredibly patient. We shipped a real project in four sessions and I actually understand React now.",
  },
  {
    offering: "spanish-1",
    student: "liam",
    rating: 5,
    comment:
      "Every lesson feels like a real conversation, not a textbook. My confidence speaking Spanish has skyrocketed.",
  },
  {
    offering: "piano-1",
    student: "chloe",
    rating: 5,
    comment:
      "Sofia makes practice fun and never makes me feel behind. I played my first full piece after six weeks.",
  },
  {
    offering: "stats-1",
    student: "noah",
    rating: 4,
    comment:
      "Marcus is super organized and the practice problems mirror the exam really closely. Highly recommend.",
  },
  {
    offering: "drawing-1",
    student: "maya",
    rating: 5,
    comment:
      "The feedback is specific and encouraging. My sketchbook looks completely different after just a month.",
  },
  {
    offering: "physics-1",
    student: "liam",
    rating: 5,
    comment:
      "Energy and motion finally make sense! Amara uses examples I can actually picture in real life.",
  },
  {
    offering: "chem-1",
    student: "jordan",
    rating: 4,
    comment:
      "Ethan breaks reactions down step by step and always checks that I understand before moving on.",
  },
];

export async function seedDatabase({ force = false } = {}) {
  const existingUsers = await User.estimatedDocumentCount();
  if (existingUsers > 0 && !force) {
    return { seeded: false, reason: "database already populated" };
  }

  if (force) {
    await Promise.all([
      User.deleteMany({}),
      Offering.deleteMany({}),
      Lesson.deleteMany({}),
      Review.deleteMany({}),
      Subject.deleteMany({}),
      SiteContent.deleteMany({}),
    ]);
  }

  await Subject.insertMany(SUBJECTS);
  await SiteContent.create({
    key: "hero",
    image: img("photo-1523240795612-9a054b0db644", 1200),
    caption: "Students learning together on TutorLoop",
  });

  const tutorDocs = await User.insertMany(
    TUTORS.map(({ key, ...rest }) => ({ ...rest, role: "tutor", isBlocked: false }))
  );
  const studentDocs = await User.insertMany(
    STUDENTS.map(({ key, ...rest }) => ({ ...rest, role: "student", isBlocked: false }))
  );

  const tutorByKey = Object.fromEntries(TUTORS.map((t, i) => [t.key, tutorDocs[i]]));
  const studentByKey = Object.fromEntries(STUDENTS.map((s, i) => [s.key, studentDocs[i]]));

  const offeringDocs = await Offering.insertMany(
    OFFERINGS.map(({ key, tutor, ...rest }) => ({
      ...rest,
      tutorId: tutorByKey[tutor]._id,
      status: "approved",
      isActive: true,
      ratingAvg: 0,
      ratingCount: 0,
    }))
  );
  const offeringByKey = Object.fromEntries(OFFERINGS.map((o, i) => [o.key, offeringDocs[i]]));

  const day = 24 * 60 * 60 * 1000;
  const reviewPayloads = [];
  for (let i = 0; i < REVIEWS.length; i++) {
    const r = REVIEWS[i];
    const offering = offeringByKey[r.offering];
    const student = studentByKey[r.student];
    const startAt = new Date(Date.now() - (10 + i * 3) * day);

    const lesson = await Lesson.create({
      offeringId: offering._id,
      tutorId: offering.tutorId,
      studentId: student._id,
      startAt,
      endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
      priceCents: offering.hourlyRateCents,
      status: "completed",
    });

    reviewPayloads.push({
      lessonId: lesson._id,
      studentId: student._id,
      offeringId: offering._id,
      rating: r.rating,
      comment: r.comment,
    });
  }

  await Review.insertMany(reviewPayloads);

  // Compute denormalized rating aggregates from the actual reviews.
  for (const offering of offeringDocs) {
    const [agg] = await Review.aggregate([
      { $match: { offeringId: offering._id } },
      {
        $group: {
          _id: "$offeringId",
          ratingAvg: { $avg: "$rating" },
          ratingCount: { $sum: 1 },
        },
      },
    ]);
    if (agg) {
      offering.ratingAvg = Math.round(agg.ratingAvg * 10) / 10;
      offering.ratingCount = agg.ratingCount;
      await offering.save();
    }
  }

  return {
    seeded: true,
    users: tutorDocs.length + studentDocs.length,
    offerings: offeringDocs.length,
    reviews: reviewPayloads.length,
  };
}

// Allow running `npm run seed` directly.
const isDirectRun =
  process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isDirectRun) {
  const { connectDB, disconnectDB } = await import("../config/db.js");
  try {
    await connectDB({ seed: false });
    const result = await seedDatabase({ force: true });
    console.log("[seed]", result);
  } finally {
    await disconnectDB();
  }
}
