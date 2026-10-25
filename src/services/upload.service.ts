import { deleteAsset, uploadAsset, type CloudinaryUploadResult } from '@/lib/cloudinary';

export const uploadService = {
  async uploadFile(file: File, section?: string): Promise<CloudinaryUploadResult> {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    return uploadAsset(buffer, file.type, section);
  },

  async removeFile(
    publicId: string,
    resourceType: 'image' | 'video' | 'raw' = 'image',
  ): Promise<void> {
    await deleteAsset(publicId, resourceType);
  },
};
