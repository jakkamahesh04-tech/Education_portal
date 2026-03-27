import React from 'react';
import { ArrowLeft, LogOut, Lock, User, Phone, Mail, Eye, EyeOff, CheckCircle2, Droplet, GraduationCap, Building2, Award, Clock, Pencil } from 'lucide-react';
import { LogoutConfirmModal } from './LogoutConfirmModal';
import { authAPI } from '../api';
import { ProfilePhotoModal } from './ProfilePhotoModal';
import adminProfilePic from '../../adminprofilepic.jpg';
import { appStorage } from './';


interface AdminProfilePageProps {
  onBack: () => void;
  onLogout?: () => void;
}

export function AdminProfilePage({ onBack, onLogout }: AdminProfilePageProps) {
  const [showPasswordModal, setShowPasswordModal] = React.useState(false);
  const [showEditModal, setShowEditModal] = React.useState(false);
  const [showLogoutModal, setShowLogoutModal] = React.useState(false);
  const [showPhotoModal, setShowPhotoModal] = React.useState(false);
  const [oldPassword, setOldPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showOldPassword, setShowOldPassword] = React.useState(false);
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [passwordError, setPasswordError] = React.useState('');
  const [showSuccess, setShowSuccess] = React.useState(false);
  const [adminPhotoUrl, setAdminPhotoUrl] = React.useState<string>(adminProfilePic);
  const [isSavingEdit, setIsSavingEdit] = React.useState(false);
  const [profileData, setProfileData] = React.useState({
    name: 'Administrator',
    userId: '',
    email: '',
    contactNumber: '',
    department: 'Administration',
    gender: '',
    bloodGroup: '',
    qualification: '',
    experience: '',
    specialization: '',
  });
  const [editProfileData, setEditProfileData] = React.useState({
    name: '',
    email: '',
    contactNumber: '',
    department: '',
    gender: '',
    bloodGroup: '',
    qualification: '',
    experience: '',
    specialization: '',
    photoUrl: '',
  });

  React.useEffect(() => {
    const loadProfile = async () => {
      try {
        const me = await authAPI.me();
        const overridesRaw = appStorage.getItem('admin_profile_overrides');
        const overrides = overridesRaw ? JSON.parse(overridesRaw) : null;
        setProfileData({
          name: overrides?.name || me.name || 'Administrator',
          userId: me.userId || me.username || '',
          email: me.email || '',
          contactNumber: overrides?.contactNumber || me.phone || '',
          department: overrides?.department || me.department || 'Administration',
          gender: overrides?.gender || me.gender || '',
          bloodGroup: overrides?.bloodGroup || me.blood_group || '',
          qualification: overrides?.qualification || '',
          experience: overrides?.experience || '',
          specialization: overrides?.specialization || '',
        });
        const nextPhoto = overrides?.photoUrl || me.avatar_url || me.profile_picture || adminProfilePic;
        setAdminPhotoUrl(nextPhoto);
        setEditProfileData({
          name: overrides?.name || me.name || 'Administrator',
          email: overrides?.email || me.email || '',
          contactNumber: overrides?.contactNumber || me.phone || '',
          department: overrides?.department || me.department || 'Administration',
          gender: overrides?.gender || me.gender || '',
          bloodGroup: overrides?.bloodGroup || me.blood_group || '',
          qualification: overrides?.qualification || '',
          experience: overrides?.experience || '',
          specialization: overrides?.specialization || '',
          photoUrl: nextPhoto,
        });
      } catch (error) {
        console.error('Error loading admin profile:', error);
        setAdminPhotoUrl(adminProfilePic);
      }
    };

    void loadProfile();
  }, []);

  const handlePasswordChange = async () => {
    setPasswordError('');
    
    // Validation
    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError('Please fill in all fields');
      return;
    }
    
    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters');
      return;
    }
    
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match');
      return;
    }
    
    try {
      await authAPI.updateMe({ current_password: oldPassword, password: newPassword });
      setShowSuccess(true);

      setTimeout(() => {
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setShowSuccess(false);
        setShowPasswordModal(false);
      }, 2000);
    } catch (error) {
      console.error('Failed to update password:', error);
      setPasswordError(error instanceof Error ? error.message : 'Failed to update password. Please try again.');
    }
  };

  const handleCloseModal = () => {
    setShowPasswordModal(false);
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError('');
    setShowSuccess(false);
  };

  const handleOpenEditModal = () => {
    setEditProfileData({
      name: profileData.name,
      email: profileData.email,
      contactNumber: profileData.contactNumber,
      department: profileData.department,
      gender: profileData.gender,
      bloodGroup: profileData.bloodGroup,
      qualification: profileData.qualification,
      experience: profileData.experience,
      specialization: profileData.specialization,
      photoUrl: adminPhotoUrl || adminProfilePic,
    });
    setShowEditModal(true);
  };

  const handleSaveProfileEdit = async () => {
    if (!editProfileData.name.trim()) {
      return;
    }

    const nextProfile = {
      ...profileData,
      name: editProfileData.name.trim(),
      email: editProfileData.email.trim(),
      contactNumber: editProfileData.contactNumber,
      department: editProfileData.department || 'Administration',
      gender: editProfileData.gender,
      bloodGroup: editProfileData.bloodGroup,
      qualification: editProfileData.qualification,
      experience: editProfileData.experience,
      specialization: editProfileData.specialization,
    };
    const nextPhotoUrl = editProfileData.photoUrl?.trim() || adminProfilePic;

    // Always persist editable admin profile fields locally so the UI is never blocked by backend-only constraints.
    setProfileData(nextProfile);
    setAdminPhotoUrl(nextPhotoUrl);
    appStorage.setItem(
      'admin_profile_overrides',
      JSON.stringify({
        ...nextProfile,
        photoUrl: nextPhotoUrl,
      }),
    );

    setIsSavingEdit(true);
    try {
      const updated = await authAPI.updateMe({
        full_name: editProfileData.name.trim(),
      });
      if (updated?.name && updated.name !== nextProfile.name) {
        const syncedProfile = {
          ...nextProfile,
          name: updated.name,
        };
        setProfileData(syncedProfile);
        appStorage.setItem(
          'admin_profile_overrides',
          JSON.stringify({
            ...syncedProfile,
            photoUrl: nextPhotoUrl,
          }),
        );
      }
      setShowEditModal(false);
    } catch (error) {
      console.error('Failed to update profile:', error);
      // Keep local changes instead of failing the entire edit flow when API update fails.
      setShowEditModal(false);
      alert('Profile updated locally. Server sync failed, please try again later.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-green-50 font-['Poppins',sans-serif] pb-8">
      {/* Header - Green Theme */}
      <div className="bg-gradient-to-r from-green-600 to-emerald-600 shadow-lg sticky top-0 z-10">
        <div className="px-4 py-4 flex items-center gap-3">
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-full hover:bg-white/20 flex items-center justify-center transition-colors active:scale-95"
          >
            <ArrowLeft className="w-6 h-6 text-white" />
          </button>
          <h2 className="text-white flex-1">Profile</h2>
          
          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {/* Change Password Button */}
            <button
              onClick={handleOpenEditModal}
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors active:scale-95"
              title="Edit Profile"
            >
              <Pencil className="w-5 h-5 text-white" />
            </button>

            {/* Change Password Button */}
            <button
              onClick={() => setShowPasswordModal(true)}
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors active:scale-95"
              title="Change Password"
            >
              <Lock className="w-5 h-5 text-white" />
            </button>
          </div>
        </div>
      </div>

      {/* Content Container - Centered with max width */}
      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Profile Header Section */}
        <div className="bg-white rounded-3xl shadow-lg p-8 mb-6">
          <div className="flex flex-col items-center">
            {/* Centered Circular Profile Photo */}
            <button
              onClick={() => setShowPhotoModal(true)}
              className="w-32 h-32 rounded-full border-4 border-green-100 shadow-xl mb-4 bg-green-200 flex items-center justify-center hover:scale-105 transition-transform active:scale-95"
            >
              <img
                src={adminPhotoUrl || adminProfilePic}
                alt={profileData.name}
                className="w-full h-full rounded-full object-cover"
              />
            </button>

            {/* Principal Badge */}
            <div className="inline-flex items-center px-4 py-1.5 bg-green-100 text-green-700 rounded-full text-sm shadow-sm mb-3">
              <span className="font-medium">Principal</span>
            </div>

            {/* Admin Name */}
            <h1 className="text-gray-900 text-center mb-2">{profileData.name}</h1>

            {/* Admin ID */}
            <p className="text-gray-500 text-sm">Admin ID: {profileData.userId}</p>
          </div>
        </div>

        {/* Personal Information Card */}
        <div className="bg-white rounded-3xl shadow-lg p-6 md:p-8 mb-6">
          {/* Card Heading */}
          <h2 className="text-gray-900 mb-6 pb-3 border-b-2 border-green-100">Personal Information</h2>
          
          <div className="space-y-4">
            {/* Email ID */}
            <div className="flex items-center gap-4 py-3 border-b border-gray-100">
              <div className="flex-shrink-0 w-10 h-10 bg-purple-50 rounded-lg flex items-center justify-center">
                <Mail className="w-5 h-5 text-purple-600" />
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                <p className="text-gray-600 text-sm">Email ID</p>
                <p className="text-gray-900 md:text-right break-all">{profileData.email}</p>
              </div>
            </div>

            {/* Contact Number */}
            <div className="flex items-center gap-4 py-3 border-b border-gray-100">
              <div className="flex-shrink-0 w-10 h-10 bg-green-50 rounded-lg flex items-center justify-center">
                <Phone className="w-5 h-5 text-green-600" />
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                <p className="text-gray-600 text-sm">Contact Number</p>
                <p className="text-gray-900 md:text-right">{profileData.contactNumber}</p>
              </div>
            </div>

           
            {/* Gender */}
            <div className="flex items-center gap-4 py-3 border-b border-gray-100">
              <div className="flex-shrink-0 w-10 h-10 bg-indigo-50 rounded-lg flex items-center justify-center">
                <User className="w-5 h-5 text-indigo-600" />
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                <p className="text-gray-600 text-sm">Gender</p>
                <p className="text-gray-900 md:text-right">{profileData.gender}</p>
              </div>
            </div>

            {/* Blood Group */}
            <div className="flex items-center gap-4 py-3">
              <div className="flex-shrink-0 w-10 h-10 bg-red-50 rounded-lg flex items-center justify-center">
                <Droplet className="w-5 h-5 text-red-600" />
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                <p className="text-gray-600 text-sm">Blood Group</p>
                <p className="text-gray-900 md:text-right">{profileData.bloodGroup}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Professional Information Card */}
        <div className="bg-white rounded-3xl shadow-lg p-6 md:p-8">
          {/* Card Heading */}
          <h2 className="text-gray-900 mb-6 pb-3 border-b-2 border-green-100">Professional Information</h2>
          
          <div className="space-y-4">
            {/* Qualification */}
            <div className="flex items-center gap-4 py-3 border-b border-gray-100">
              <div className="flex-shrink-0 w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-orange-600" />
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                <p className="text-gray-600 text-sm">Qualification</p>
                <p className="text-gray-900 md:text-right">{profileData.qualification}</p>
              </div>
            </div>
             {/* Department */}
            <div className="flex items-center gap-4 py-3 border-b border-gray-100">
              <div className="flex-shrink-0 w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                <Building2 className="w-5 h-5 text-blue-600" />
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                <p className="text-gray-600 text-sm">Department</p>
                <p className="text-gray-900 md:text-right">{profileData.department}</p>
              </div>
            </div>

            {/* Specialization */}
            <div className="flex items-center gap-4 py-3 border-b border-gray-100 ">
                          <div className="flex-shrink-0 w-10 h-10 bg-purple-50 rounded-lg flex items-center justify-center">
                <Award className="w-5 h-5 text-purple-600" />
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                <p className="text-gray-600 text-sm">Specialization</p>
                <p className="text-gray-900 md:text-right">{profileData.specialization}</p>
              </div>
            </div>

            {/* Experience */}
            <div className="flex items-center gap-4 py-3 border-b border-gray-100">
              <div className="flex-shrink-0 w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                <Clock className="w-5 h-5 text-blue-600" />
              </div>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                <p className="text-gray-600 text-sm">Experience</p>
                <p className="text-gray-900 md:text-right">{profileData.experience}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Password Change Modal */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 max-h-[85vh] overflow-y-auto">
            <h2 className="text-gray-900 mb-5">Edit Profile</h2>
            <div className="space-y-4">
              <input
                type="text"
                value={editProfileData.name}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, name: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Name"
              />
              <input
                type="email"
                value={editProfileData.email}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, email: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Email"
              />
              <input
                type="text"
                value={editProfileData.contactNumber}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, contactNumber: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Contact Number"
              />
              <input
                type="text"
                value={editProfileData.department}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, department: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Department"
              />
              <select
                value={editProfileData.gender}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, gender: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
              <select
                value={editProfileData.bloodGroup}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, bloodGroup: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                <option value="">Select Blood Group</option>
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
              </select>
              <input
                type="text"
                value={editProfileData.qualification}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, qualification: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Qualification"
              />
              <input
                type="text"
                value={editProfileData.specialization}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, specialization: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Specialization"
              />
              <input
                type="text"
                value={editProfileData.experience}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, experience: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Experience"
              />
              <input
                type="text"
                value={editProfileData.photoUrl}
                onChange={(e) => setEditProfileData((prev) => ({ ...prev, photoUrl: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Profile Photo URL"
              />
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowEditModal(false)}
                className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveProfileEdit}
                disabled={isSavingEdit}
                className="flex-1 px-6 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors disabled:opacity-70"
              >
                {isSavingEdit ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password Change Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-8 relative">
            {/* Success State */}
            {showSuccess ? (
              <div className="text-center py-8">
                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-10 h-10 text-green-600" />
                </div>
                <h3 className="text-gray-900 mb-2">Password Changed!</h3>
                <p className="text-gray-600">Your password has been updated successfully.</p>
              </div>
            ) : (
              <>
                <h2 className="text-gray-900 mb-6">Change Password</h2>
                
                <div className="space-y-4 mb-6">
                  {/* Old Password */}
                  <div className="relative">
                    <input
                      type={showOldPassword ? 'text' : 'password'}
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      placeholder="Old Password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPassword(!showOldPassword)}
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showOldPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>

                  {/* New Password */}
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      placeholder="New Password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>

                  {/* Confirm Password */}
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                      placeholder="Confirm New Password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Error Message */}
                {passwordError && (
                  <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                    <p className="text-red-600 text-sm">{passwordError}</p>
                  </div>
                )}

                {/* Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={handleCloseModal}
                    className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handlePasswordChange}
                    className="flex-1 px-6 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors"
                  >
                    Update
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Logout Confirm Modal */}
      {showLogoutModal && (
        <LogoutConfirmModal
          onClose={() => setShowLogoutModal(false)}
          onConfirm={onLogout}
        />
      )}

      {/* Profile Photo Modal */}
      {showPhotoModal && (
        <ProfilePhotoModal
          photoUrl={adminPhotoUrl || adminProfilePic}
          userName={profileData.name}
          onClose={() => setShowPhotoModal(false)}
          themeColor="green"
        />
      )}
    </div>
  );
}
