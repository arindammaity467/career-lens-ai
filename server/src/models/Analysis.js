import mongoose from "mongoose";

const analysisSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },
    candidateName: { type: String, trim: true, maxlength: 120 },
    resumeText: { type: String, required: true, maxlength: 50000 },
    jobDescription: { type: String, required: true, maxlength: 30000 },
    result: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);

export default mongoose.model("Analysis", analysisSchema);
