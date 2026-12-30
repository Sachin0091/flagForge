import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import connect from "@/utlis/db";
import QuestionModel from "@/models/qustionsSchema";
import UserModel from "@/models/userSchema";
import { authOptions } from "@/lib/authOptions";

const reply = (status: number, message: string, success = false) =>
  NextResponse.json({ success, message }, { status });

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return reply(401, "Unauthorized");

  try {
    await connect();
    // Read the role from the database, so removing it takes effect at once.
    const user = await UserModel.findOne({ email: session.user.email });
    if (user?.role !== "Admin") return reply(403, "Only admins can create questions");

    const body = await req.json().catch(() => null);
    const { title, description, category, flag, link } = body ?? {};
    const points = Number(body?.points);
    if (![title, description, category, flag].every(isText) || !Number.isFinite(points) || points <= 0) {
      return reply(400, "Something is missing!");
    }
    if (link && !(isText(link) && /^https?:\/\//i.test(link))) {
      return reply(400, "The link must start with http:// or https://");
    }

    await QuestionModel.create({ title, description, category, flag, points, link });
    return reply(201, "Your qustion has been created", true);
  } catch (error) {
    console.error("Could not create question:", error);
    return reply(500, "An error occurred");
  }
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return reply(401, "Unauthorized");

  const page = Math.max(1, parseInt(request.nextUrl.searchParams.get("page") ?? "1", 10) || 1);
  const limit = 6;
  try {
    await connect();
    const user = await UserModel.findOne({ email: session.user.email });
    if (!user) return reply(404, "User not found");
    const questions = await QuestionModel.find()
      .select("-flag")
      .skip((page - 1) * limit)
      .limit(limit);
    return NextResponse.json({ data: questions, totalScore: user.totalScore });
  } catch (error) {
    console.error("Could not load questions:", error);
    return reply(500, "An error occurred");
  }
}
