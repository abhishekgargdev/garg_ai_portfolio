import { connectDB } from '@/lib/db';
import {
  SkillCategoryModel,
  type SkillCategoryDocument,
} from '@/models/skill-category.model';
import type { SkillCategoryData } from '@/types/skills';

function mapDocToDto(doc: SkillCategoryDocument): SkillCategoryData {
  return {
    id: String(doc._id),
    name: doc.name,
    icon: doc.icon || 'code',
    order: typeof doc.order === 'number' ? doc.order : 0,
    skills: Array.isArray(doc.skills)
      ? doc.skills.map((skill) => ({
          name: skill.name,
          iconKey: skill.iconKey,
          level: skill.level,
          yearsUsed: skill.yearsUsed,
          featured: Boolean(skill.featured),
        }))
      : [],
  };
}

export const skillsRepository = {
  /**
   * Lists all published and visible SkillCategory documents sorted by `order` ascending.
   */
  async listPublished(): Promise<SkillCategoryData[]> {
    await connectDB();

    const docs = await SkillCategoryModel.find({
      status: 'published',
      visible: true,
    })
      .sort({ order: 1, createdAt: 1 })
      .lean<SkillCategoryDocument[]>();

    return docs.map(mapDocToDto);
  },
};
