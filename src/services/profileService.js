import { validateAvatarFile } from '@/utils/validations';

export async function getProfile(supabase, userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) throw error;
  return data;
}

export async function updateProfile(supabase, userId, updates) {
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateEmail(supabase, newEmail) {
  const { data, error } = await supabase.auth.updateUser({
    email: newEmail.trim(),
  });
  if (error) throw error;
  return data;
}

export async function getAvatarSignedUrl(supabase, avatarPath) {
  if (!avatarPath) return null;
  if (avatarPath.startsWith('http')) return avatarPath;

  const { data, error } = await supabase.storage
    .from('avatars')
    .createSignedUrl(avatarPath, 3600);

  if (error) return null;
  return data?.signedUrl || null;
}

export async function uploadAvatar(supabase, userId, file, oldAvatarPath = null) {
  const validation = validateAvatarFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const filePath = `${userId}/avatar-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) throw uploadError;

  if (oldAvatarPath && !oldAvatarPath.startsWith('http')) {
    await supabase.storage.from('avatars').remove([oldAvatarPath]);
  }

  const updatedProfile = await updateProfile(supabase, userId, {
    avatar_url: filePath,
  });

  const signedUrl = await getAvatarSignedUrl(supabase, filePath);
  return { profile: updatedProfile, signedUrl };
}

export async function removeAvatar(supabase, userId, currentAvatarPath) {
  if (currentAvatarPath && !currentAvatarPath.startsWith('http')) {
    const { error: removeError } = await supabase.storage
      .from('avatars')
      .remove([currentAvatarPath]);
    if (removeError) throw removeError;
  }

  return await updateProfile(supabase, userId, { avatar_url: null });
}
