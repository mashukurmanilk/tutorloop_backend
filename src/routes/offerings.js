import { Router } from "express";
import { Offering } from "../models/Offering.js";
import { User } from "../models/User.js";

const router = Router();

const ACTIVE_FILTER = { status: "approved", isActive: true };

const SORTS = {
  newest: { field: "createdAt", dir: -1, idDir: -1 },
  rating: { field: "ratingAvg", dir: -1, idDir: -1 },
  price_asc: { field: "hourlyRateCents", dir: 1, idDir: 1 },
  price_desc: { field: "hourlyRateCents", dir: -1, idDir: -1 },
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const encodeCursor = (item, field) =>
  Buffer.from(JSON.stringify({ v: item[field], id: String(item._id) })).toString("base64url");

const decodeCursor = (cursor) => {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (typeof parsed.id !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
};

const serialize = (o) => ({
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

router.get("/offerings", async (req, res, next) => {
  try {
    const { q, subject, minPrice, maxPrice, sort = "rating", cursor, limit = "12" } = req.query;
    const sortSpec = SORTS[sort] ?? SORTS.rating;
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 12, 1), 50);

    const filter = { ...ACTIVE_FILTER };
    if (typeof q === "string" && q.trim()) {
      const re = new RegExp(escapeRegex(q.trim()), "i");
      filter.$or = [{ title: re }, { subject: re }, { description: re }];
    }
    if (typeof subject === "string" && subject.trim()) {
      filter.subject = subject.trim();
    }
    const priceFilter = {};
    if (minPrice !== undefined) {
      const v = Number(minPrice);
      if (Number.isFinite(v)) priceFilter.$gte = Math.round(v * 100);
    }
    if (maxPrice !== undefined) {
      const v = Number(maxPrice);
      if (Number.isFinite(v)) priceFilter.$lte = Math.round(v * 100);
    }
    if (Object.keys(priceFilter).length) filter.hourlyRateCents = priceFilter;

    if (typeof cursor === "string" && cursor) {
      const decoded = decodeCursor(cursor);
      if (decoded) {
        const op = sortSpec.dir === 1 ? "$gt" : "$lt";
        const idOp = sortSpec.idDir === 1 ? "$gt" : "$lt";
        const val = sortSpec.field === "createdAt" ? new Date(decoded.v) : decoded.v;
        filter.$and = [
          {
            $or: [
              { [sortSpec.field]: { [op]: val } },
              {
                [sortSpec.field]: val,
                _id: { [idOp]: decoded.id },
              },
            ],
          },
        ];
      }
    }

    const docs = await Offering.find(filter)
      .sort({ [sortSpec.field]: sortSpec.dir, _id: sortSpec.idDir })
      .limit(pageSize + 1)
      .populate("tutorId", "name image headline plan")
      .lean();

    const hasMore = docs.length > pageSize;
    const page = hasMore ? docs.slice(0, pageSize) : docs;
    const last = page[page.length - 1];

    res.json({
      items: page.map(serialize),
      nextCursor: hasMore && last ? encodeCursor(last, sortSpec.field) : null,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/tutors", async (_req, res, next) => {
  try {
    const tutors = await User.find({ role: "tutor", isBlocked: false })
      .sort({ createdAt: 1 })
      .limit(12)
      .lean();

    const aggregates = await Offering.aggregate([
      { $match: ACTIVE_FILTER },
      {
        $group: {
          _id: "$tutorId",
          offeringCount: { $sum: 1 },
          avgRating: { $avg: "$ratingAvg" },
        },
      },
    ]);
    const byTutor = Object.fromEntries(aggregates.map((a) => [String(a._id), a]));

    res.json({
      items: tutors.map((t) => ({
        id: String(t._id),
        name: t.name,
        image: t.image,
        headline: t.headline,
        bio: t.bio,
        plan: t.plan,
        offeringCount: byTutor[String(t._id)]?.offeringCount ?? 0,
        averageRating: Math.round((byTutor[String(t._id)]?.avgRating ?? 0) * 10) / 10,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/offerings/:id", async (req, res, next) => {
  try {
    const offering = await Offering.findOne({ ...ACTIVE_FILTER, _id: req.params.id })
      .populate("tutorId", "name image headline bio plan")
      .lean();
    if (!offering) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Offering not found" } });
    }
    res.json(serialize(offering));
  } catch (err) {
    next(err);
  }
});

export default router;
