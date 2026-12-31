
import React, { useRef, useState } from "react";
import { useMessageBox } from "./Notification"; 
import { MESSAGE_TYPES, BannerMessages, ApiEndpoints } from "./Constants";

export function PhotoUploadComponent({
    setPhotoFile,
    setPhotoPreview,
    photoSrc,
    errorMsg,
    setPhotoError,
    onDeletePhoto,
    readOnly = false
}) {
    const fileInputRef = useRef(null);
    const [showMenu, setShowMenu] = useState(false);
    const [showPhotoModal, setShowPhotoModal] = useState(false);
    const handleUploadClick = () => {
        setShowMenu(false);
        fileInputRef.current?.click();
    };

    // const handlePhotoChange = (event) => {
    //     const file = event.target.files[0];
    //     if (file) {
    //         setPhotoFile(file); // store file for later upload

    //         const reader = new FileReader();
    //         reader.onloadend = () => {
    //             setPhotoPreview(reader.result); // show preview
    //         };
    //         reader.readAsDataURL(file);
    //     }
    // };

// const handlePhotoChange = (event) => {
//   const file = event.target.files[0];
//   if (!file) return;

//   const reader = new FileReader();
//   reader.onloadend = () => {
//     // reader.result = "data:image/png;base64,..."
//     const base64String = reader.result.split(',')[1]; // remove the "data:image/png;base64," prefix
//     setPhotoFile(base64String); // ✅ only base64 string
//   };
//   reader.readAsDataURL(file);
// };

    const handlePhotoChange = (event) => {
        const file = event.target.files?.[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            setPhotoError("Only JPG, PNG and WEBP images are allowed.");
            event.target.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setPhotoError("Image size must not exceed 5 MB.");
            event.target.value = "";
            return;
        }

        setPhotoError("");

        setPhotoFile(file);

        const previewUrl = URL.createObjectURL(file);
        setPhotoPreview(previewUrl);

        event.target.value = "";
    };

    const handleViewPhoto = () => {
        setShowMenu(false);
    setShowPhotoModal(true);
    };

    const handleDeletePhoto = () => {
        setShowMenu(false);

        if (onDeletePhoto) {
            onDeletePhoto();
        }
    };

    return (
        <div className="flex flex-col items-center space-y-2">

            {/* Profile Photo */}
            <div className="relative">

                <div className="w-32 h-32 rounded-full overflow-hidden border flex items-center justify-center bg-gray-200">

                    {photoSrc ? (
                        <img
                            src={photoSrc}
                            alt="User Avatar"
                            className="w-full h-full object-cover"
                            onLoad={() => {
            console.log("Profile image loaded:", photoSrc);
        }}
        onError={() => {
            console.log("Profile image failed:", photoSrc);
        }}
                        />
                    ) : (
                        <span className="text-gray-600">
                            Photo
                        </span>
                    )}

                </div>

                {/* Camera Icon */}
                {!readOnly && (
                    <button
                        type="button"
                        onClick={() => setShowMenu(!showMenu)}
                        className="absolute bottom-1 right-1 bg-blue-600 text-white rounded-full w-9 h-9 flex items-center justify-center border-2 border-white hover:bg-blue-700"
                        title="Manage Profile Photo"
                    >
                        <span className="text-lg">📷</span>
                    </button>
                )}

                {/* Photo Options Menu */}
                {showMenu && (
                    <div className="absolute top-full mt-2 right-0 bg-white border rounded-md shadow-lg w-48 z-50">

                        <button
                            type="button"
                            onClick={handleUploadClick}
                            className="w-full text-left px-4 py-2 hover:bg-gray-100"
                        >
                            📤 {photoSrc ? "Replace Photo" : "Upload Photo"}
                        </button>

                        {photoSrc && (
                            <>
                                <button
                                    type="button"
                                    onClick={handleViewPhoto}
                                    className="w-full text-left px-4 py-2 hover:bg-gray-100"
                                >
                                    👁 View Photo
                                </button>

                                <button
                                    type="button"
                                    onClick={handleDeletePhoto}
                                    className="w-full text-left px-4 py-2 hover:bg-gray-100 text-red-600"
                                >
                                    🗑 Delete Photo
                                </button>
                            </>
                        )}

                    </div>
                )}

            </div>

            {/* Hidden File Input */}
            <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                ref={fileInputRef}
                onChange={handlePhotoChange}
                className="hidden"
            />

            {readOnly && !photoSrc && (
                <p className="text-gray-500 text-sm">
                    No photo available
                </p>
            )}

            {errorMsg && (
                <p className="text-red-600 text-sm">
                    {errorMsg}
                </p>
            )}



            {showPhotoModal && photoSrc && (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-[9999] p-4">

        <div className="relative bg-white rounded-lg p-4 max-w-lg w-full">

            {/* Close Button */}
            <button  type="button" onClick={() => setShowPhotoModal(false)} className="absolute top-2 right-3 text-2xl font-bold text-gray-600 hover:text-red-600">
                &times;
            </button><h2 className="text-lg font-semibold text-gray-800 text-center mb-3 mt-4">Preview </h2>
            {/* Photo */}
            <div className="mt-8 flex justify-center">
                <img
                    src={photoSrc}
                    alt="Profile Photo"
                    className="max-h-[70vh] max-w-full object-contain rounded-lg"
                />
            </div>

        </div>
    </div>
)}

        </div>
    );
}
