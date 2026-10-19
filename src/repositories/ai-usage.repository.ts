import { connectDB } from '@/lib/db';
import { AiUsageModel, type AiUsageDocument } from '@/models';

export const aiUsageRepository = {
  async listRecent(limit = 50): Promise<AiUsageDocument[]> {
    await connectDB();
    return AiUsageModel.find()
      .sort({ createdAt: -1 })
      .limit(Math.min(limit, 200))
      .lean<AiUsageDocument[]>();
  },

  async getProviderSummary(): Promise<
    Array<{
      provider: string;
      totalCalls: number;
      successCalls: number;
      avgLatencyMs: number;
      totalTokens: number;
    }>
  > {
    await connectDB();
    return AiUsageModel.aggregate([
      {
        $group: {
          _id: '$provider',
          totalCalls: { $sum: 1 },
          successCalls: { $sum: { $cond: ['$success', 1, 0] } },
          avgLatencyMs: { $avg: '$latencyMs' },
          totalTokens: { $sum: { $ifNull: ['$tokens', 0] } },
        },
      },
      {
        $project: {
          _id: 0,
          provider: '$_id',
          totalCalls: 1,
          successCalls: 1,
          avgLatencyMs: { $round: ['$avgLatencyMs', 0] },
          totalTokens: 1,
        },
      },
    ]);
  },
};
