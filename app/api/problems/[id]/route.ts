import { NextRequest, NextResponse } from "next/server";
import { isValidObjectId } from "mongoose";
import { getServerSession } from "next-auth";
import connect from "@/utlis/db";
import QuestionModel from "@/models/qustionsSchema";
import UserModel from "@/models/userSchema";
import UserQuestionModel from "@/models/userQuestionSchema";
import { authOptions } from "@/lib/authOptions";

type Context = { params: Promise<{ id: string }> };

const reply = (status: number, message: string, success = false) =>
  NextResponse.json({ success, message }, { status });

export async function GET(_: NextRequest, { params }: Context) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session) return reply(401, "Unauthorized");
  if (!isValidObjectId(id)) return reply(404, "Question not found");

  try {
    await connect();
    const qustion = await QuestionModel.findById(id).select("-flag");
    if (!qustion) return reply(404, "Question not found");
    return NextResponse.json({ qustion });
  } catch (error) {
    console.error("Could not load question:", error);
    return reply(500, "An error occurred");
  }
}

export async function POST(req: NextRequest, { params }: Context) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return reply(401, "Unauthorized");
  if (!isValidObjectId(id)) return reply(404, "Question not found");

  const body = await req.json().catch(() => null);
  if (typeof body?.flag !== "string") return reply(400, "A flag is required");

  try {
    await connect();
    const user = await UserModel.findOne({ email: session.user.email });
    if (!user) return reply(404, "User not found");
    const question = await QuestionModel.findById(id);
    if (!question) return reply(404, "Question not found");
    if (body.flag !== question.flag) return reply(400, "Wrong flag, try again.");

    // The unique index lets only one solve per user and question be stored, so
    // repeated or simultaneous submissions cannot score twice.
    await UserQuestionModel.init();
    try {
      await UserQuestionModel.create({
        userId: user._id,
        questionId: question._id,
        scoredPoint: question.points,
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        return reply(409, "You have already solved this question.");
      }
      throw error;
    }
    await UserModel.updateOne({ _id: user._id }, { $inc: { totalScore: question.points } });
    return reply(201, "Your Flag Is Right!", true);
  } catch (error) {
    console.error("Could not check flag:", error);
    return reply(500, "An error occurred");
  }
}
