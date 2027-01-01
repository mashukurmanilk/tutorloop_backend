import { Router } from "express";
import { User } from "../models/User.js";
import { Offering } from "../models/Offering.js";
import { Lesson } from "../models/Lesson.js";
import { Review } from "../models/Review.js";
import { Subject } from "../models/Subject.js";
import { SiteContent } from "../models/SiteContent.js";

const router = Router();

const ACTIVE_FILTER = { status: "approved", isActive: true };

const toPublicOffering = (o) => ({
  id: String(o._id),
  title: o.title,
  subject: o.subject,
  level: o.level,
  description: o.description,
  hourlyRateCents: o.hourlyRateCents,
  mode: o.mode,
  location: o.location,
  images: o.images,
  ratingAvg: o.ratingAvg,
  ratingCount: o.ratingCount,
  tutor: o.tutorId
    ? {
        id: String(o.tutorId._id),
        name: o.tutorId.name,
        image: o.tutorId.image,
        headline: o.tutorId.headline,
        plan: o.tutorId.plan,
      }
    : null,
});

router.get("/landing", async (_req, res, next) => {
  try {
    const [hero, tutorCount, offeringCount, completedLessons, reviewAgg, subjectsRaw, featured, reviews] =
      await Promise.all([
        SiteContent.findOne({ key: "hero" }).lean(),
        User.countDocuments({ role: "tutor", isBlocked: false }),
        Offering.countDocuments(ACTIVE_FILTER),
        Lesson.countDocuments({ status: "completed" }),
        Review.aggregate([{ $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } }]),
        Subject.find().sort({ name: 1 }).lean(),
        Offering.find(ACTIVE_FILTER)
          .sort({ ratingAvg: -1, ratingCount: -1, createdAt: -1 })
          .limit(6)
          .populate("tutorId", "name image headline plan")
          .lean(),
        Review.find()
          .sort({ createdAt: -1 })
          .limit(4)
          .populate("studentId", "name image")
          .populate({ path: "offeringId", select: "title subject", populate: { path: "tutorId", select: "name" } })
          .lean(),
      ]);

    const offeringCounts = await Offering.aggregate([
      { $match: ACTIVE_FILTER },
      { $group: { _id: "$subject", count: { $sum: 1 } } },
    ]);
    const countBySubject = Object.fromEntries(offeringCounts.map((c) => [c._id, c.count]));

    const rating = reviewAgg[0]?.avg ?? 0;

    res.json({
      hero: {
        image: hero?.image ?? "",
        caption: hero?.caption ?? "",
      },
      stats: {
        tutorCount,
        offeringCount,
        completedLessons,
        reviewCount: reviewAgg[0]?.count ?? 0,
        averageRating: Math.round(rating * 10) / 10,
        subjectCount: subjectsRaw.length,
      },
      subjects: subjectsRaw.map((s) => ({
        id: String(s._id),
        name: s.name,
        description: s.description,
        image: s.image,
        offeringCount: countBySubject[s.name] ?? 0,
      })),
      featuredOfferings: featured.map(toPublicOffering),
      testimonials: reviews
        .filter((r) => r.studentId && r.offeringId)
        .map((r) => ({
          id: String(r._id),
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt,
          student: {
            name: r.studentId.name,
            image: r.studentId.image,
          },
          offering: {
            title: r.offeringId.title,
            subject: r.offeringId.subject,
            tutorName: r.offeringId.tutorId?.name ?? "",
          },
        })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
