'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Trash2, Mail, Calendar, ShieldCheck, User as UserIcon } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  getProfile,
  updateProfile,
  updateEmail,
  uploadAvatar,
  removeAvatar,
  getAvatarSignedUrl,
} from '@/services/profileService';
import { formatDate } from '@/utils/dateHelpers';
import { useToast } from '@/context/ToastContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

export default function ProfilePage() {
  const router = useRouter();
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [confirmRemoveAvatar, setConfirmRemoveAvatar] = useState(false);

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [avatarUrl, setAvatarUrl] = useState(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [bio, setBio] = useState('');

  const [newEmail, setNewEmail] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const supabase = createClient();
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        if (!currentUser) return;

        setUser(currentUser);
        setNewEmail(currentUser.email || '');

        const prof = await getProfile(supabase, currentUser.id);
        setProfile(prof);
        setFullName(prof.full_name || '');
        setPhone(prof.phone || '');
        setDateOfBirth(prof.date_of_birth || '');
        setGender(prof.gender || '');
        setBio(prof.bio || '');

        if (prof.avatar_url) {
          const signed = await getAvatarSignedUrl(supabase, prof.avatar_url);
          setAvatarUrl(signed);
        }
      } catch (err) {
        toast.error(err.message || 'Failed to load profile.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [toast]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const updated = await updateProfile(supabase, user.id, {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        date_of_birth: dateOfBirth || null,
        gender: gender || null,
        bio: bio.trim() || null,
      });
      setProfile(updated);
      toast.success('Profile updated successfully.');
      router.refresh();
    } catch (err) {
      toast.error(err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploadingAvatar(true);
    try {
      const supabase = createClient();
      const { profile: updated, signedUrl } = await uploadAvatar(
        supabase,
        user.id,
        file,
        profile?.avatar_url
      );
      setProfile(updated);
      setAvatarUrl(signedUrl);
      toast.success('Profile picture updated.');
      router.refresh();
    } catch (err) {
      toast.error(err.message || 'Failed to upload profile picture.');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user) return;
    setUploadingAvatar(true);
    try {
      const supabase = createClient();
      const updated = await removeAvatar(supabase, user.id, profile?.avatar_url);
      setProfile(updated);
      setAvatarUrl(null);
      setConfirmRemoveAvatar(false);
      toast.success('Profile picture removed.');
      router.refresh();
    } catch (err) {
      toast.error(err.message || 'Failed to remove profile picture.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleEmailUpdate = async (e) => {
    e.preventDefault();
    if (!newEmail.trim() || newEmail.trim() === user?.email) return;
    setSavingEmail(true);
    try {
      const supabase = createClient();
      await updateEmail(supabase, newEmail);
      toast.success(
        'Verification email sent! Please check both your old and new inbox to confirm.'
      );
    } catch (err) {
      toast.error(err.message || 'Failed to update email.');
    } finally {
      setSavingEmail(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading your profile..." />;

  const initials = (fullName || user?.email || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          My Profile
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your personal information, profile picture, and email address
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile Overview Card */}
        <Card className="lg:col-span-1 h-fit">
          <CardContent className="flex flex-col items-center text-center p-6">
            <div className="relative mb-4">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName || 'Profile'}
                  className="h-24 w-24 rounded-full object-cover border-2 border-emerald-500/30 shadow-sm"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-600 text-2xl font-bold text-white shadow-sm">
                  {initials}
                </div>
              )}
            </div>

            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {fullName || 'Unnamed User'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
              {user?.email}
            </p>
            <Badge variant="success" className="mb-5">
              <ShieldCheck className="h-3.5 w-3.5 mr-1" />
              Active Account
            </Badge>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              <Button
                variant="outline"
                size="sm"
                loading={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="h-4 w-4" />
                {avatarUrl ? 'Replace Photo' : 'Upload Photo'}
              </Button>
              {avatarUrl && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmRemoveAvatar(true)}
                  className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                  Remove
                </Button>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              JPG, PNG or WebP. Max 2MB.
            </p>

            <div className="w-full mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-left text-sm">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Member Since
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-200">
                  {formatDate(profile?.created_at, profile?.date_format)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-2">
                  <UserIcon className="h-4 w-4" />
                  Currency
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-200">
                  {profile?.currency || 'LKR'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Edit Personal Info & Email */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Personal Information
              </h3>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    id="fullName"
                    label="Full Name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Perera"
                    required
                  />
                  <Input
                    id="phone"
                    label="Phone Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+94 77 123 4567"
                  />
                  <Input
                    id="dob"
                    type="date"
                    label="Date of Birth"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                  <div className="space-y-1.5">
                    <label
                      htmlFor="gender"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      Gender (Optional)
                    </label>
                    <select
                      id="gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                    >
                      <option value="">Prefer not to say</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="non_binary">Non-binary</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="bio"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Personal Bio
                  </label>
                  <textarea
                    id="bio"
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="A short note about yourself and your financial goals..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" loading={saving}>
                    Save Changes
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="h-4 w-4 text-emerald-600" />
                Email Address
              </h3>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleEmailUpdate} className="space-y-4">
                <Input
                  id="email"
                  type="email"
                  label="Email Address"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  helperText="Changing your email requires verification via Supabase Auth."
                  required
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="outline"
                    loading={savingEmail}
                    disabled={!newEmail.trim() || newEmail.trim() === user?.email}
                  >
                    Update Email
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmRemoveAvatar}
        onClose={() => setConfirmRemoveAvatar(false)}
        onConfirm={handleRemoveAvatar}
        title="Remove Profile Picture"
        message="Are you sure you want to remove your profile picture?"
        confirmText="Remove"
        loading={uploadingAvatar}
      />
    </div>
  );
}
