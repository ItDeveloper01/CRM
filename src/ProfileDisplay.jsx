import React, { useEffect, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { PhotoUploadComponent } from './PhotoUploadComponent';
import 'tailwindcss/tailwind.css';
import { useGetSessionUser } from './SessionContext';
import { getEmptyUserObj } from './Model/UserModel';
import axios from "axios";
import config from "./config";
import { useMessageBox } from "./Notification";
import { MESSAGE_TYPES, BannerMessages, ApiEndpoints } from "./Constants";
import MessageBox from "./MessageBox";


export default function ProfileDisplay() {
    const navigate = useNavigate();
    const location = useLocation();
    const { user: sessionUser } = useGetSessionUser();
    const user = location.state?.user || sessionUser || getEmptyUserObj();
    const [userObjects, setUserObjects] = useState(user.userObj || getEmptyUserObj());
    const [photoPreviewSrc, setPhotoPreview] = useState("");
    const [assignments, setAssignments] = useState([]);
    // const photoUrl = userObjects.photoPath
    //   ? `${config.apiUrl}/${userObjects.photoPath}`
    //   : null;
    const [photoFile, setPhotoFile] = useState(null);
    const [photoError, setPhotoError] = useState("");
    const handleBack = () => navigate("/dashboard");
    const getProfileDetailsEndPoint = config.apiUrl + "/Users/GetProfileDetails";
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const { showMessage } = useMessageBox();

    // const fetchProfileDetails = useCallback(async () => {
    //     try {
    //         const userId = userObjects?.userId;

    //         if (!userId) return;

    //         const response = await axios.get(getProfileDetailsEndPoint, {
    //             params: { userId }
    //         });

    //     //     const details = response.data.userDetails;

    //     //     setUserObjects(details);
    //     //     setAssignments(response.data.assignments || []);
    //     //     setPhotoPreview(null);

    //     // } catch (error) {
    //     //     console.error("Error fetching profile details:", error);
    //     // }
    // }, [userObjects?.userId]);
    debugger;
    const fetchProfileDetails = useCallback(async () => {
        try {
            const userId = userObjects?.userId;
            if (!userId) return;
            const response = await axios.get(getProfileDetailsEndPoint, {
                params: { userId }
            });
            const details = response.data.userDetails;
            setUserObjects(details);
            setAssignments(response.data.assignments || []);
            if (details?.profilePhotoPath) {
                const updatedPhotoUrl =
                    `${config.apiUrl}/Users/GetProfilePhoto?userId=${encodeURIComponent(userId)}&t=${Date.now()}`;
                setPhotoPreview(updatedPhotoUrl);
                console.log("Profile Photo URL:", updatedPhotoUrl);
            } else {
                setPhotoPreview(null);
            }
        } catch (error) {
            console.error("Error fetching profile details:",error.response?.data || error.message);
        }
    }, [userObjects?.userId, getProfileDetailsEndPoint]);
    useEffect(() => {
        fetchProfileDetails();
    }, [fetchProfileDetails]);
  
useEffect(() => {
    if (!photoFile || !userObjects?.userId) return;

    const uploadProfilePhoto = async () => {
        try {
            const formData = new FormData();

            formData.append("UserId", userObjects.userId);
            formData.append("ProfilePhoto", photoFile);

            const response = await axios.post(
                `${config.apiUrl}/Users/UploadProfilePhoto`,
                formData
            );

            if (response.data.success) {

                // Generate a fresh URL after successful upload
                const updatedPhotoUrl =
                    `${config.apiUrl}/Users/GetProfilePhoto?userId=${encodeURIComponent(userObjects.userId)}&t=${Date.now()}`;

                // Update avatar immediately
                setPhotoPreview(updatedPhotoUrl);

                // Clear selected file
                setPhotoFile(null);

                // Update navbar profile photo
                window.dispatchEvent(
                    new CustomEvent("crm:profile-photo-updated", {
                        detail: {
                            photoUrl: updatedPhotoUrl
                        }
                    })
                );

                // Refresh profile details from database
                await fetchProfileDetails();

                showMessage(
                    "Profile photo uploaded successfully!",
                    MESSAGE_TYPES.SUCCESS
                );
            } else {
                setPhotoFile(null);

                showMessage(
                    response.data.message || "Photo upload failed.",
                    MESSAGE_TYPES.ERROR
                );
            }

        } catch (error) {
            console.error(
                "Profile photo upload failed:",
                error.response?.data || error.message
            );

            setPhotoFile(null);

            showMessage(
                error.response?.data?.message ||
                "Failed to upload profile photo.",
                MESSAGE_TYPES.ERROR
            );
        }
    };

    uploadProfilePhoto();

}, [photoFile, userObjects?.userId]);

    // const updatedPhotoUrl =
    //     `${config.apiUrl}/Users/GetProfilePhoto?userId=${encodeURIComponent(userObjects.userId)}&t=${Date.now()}`;
    // setPhotoPreview(updatedPhotoUrl);
    // window.dispatchEvent(
    //     new CustomEvent("crm:profile-photo-updated", {
    //         detail: { photoUrl: updatedPhotoUrl }
    //     })
    // );
    // if (response.data.success) {
    //     const isReplacingPhoto = Boolean(photoPreviewSrc);
    //     const updatedPhotoUrl =
    //         `${config.apiUrl}/Users/GetProfilePhoto?userId=${encodeURIComponent(userObjects.userId)}&t=${Date.now()}`;
    //     setPhotoPreview(updatedPhotoUrl);
    //     setPhotoFile(null);
    //     window.dispatchEvent(
    //         new CustomEvent("crm:profile-photo-updated", {
    //             detail: { photoUrl: updatedPhotoUrl }
    //         })
    //     );
    //     setSuccessMessage(
    //         isReplacingPhoto
    //             ? "Profile photo replaced successfully!"
    //             : "Profile photo uploaded successfully!"
    //     );
    //     setShowSuccessModal(true);
    // }
    debugger;
    // const handleDeletePhoto = async () => {
    //     const confirmDelete = window.confirm(
    //         "Are you sure you want to delete your profile photo?"
    //     );

    //     if (!confirmDelete) return;

    //     try {
    //         // Get the JWT token from your existing login storage
    //         const token = localStorage.getItem("token");

    //         const response = await axios.delete(
    //             `${config.apiUrl}/Users/DeleteProfilePhoto`,
    //             {
    //                 params: {
    //                     userId: userObjects.userId
    //                 },
    //                 headers: {
    //                     Authorization: `Bearer ${token}`
    //                 }
    //             }
    //         );
    //         if (response.data.success) {
    //             setPhotoPreview(null);
    //             setPhotoFile(null);
    //             setPhotoError("");
    //             await fetchProfileDetails();
    //             alert("Profile photo deleted successfully.");
    //         }
    //     } catch (error) {
    //         console.error(
    //             "Delete profile photo failed:",
    //             error.response?.data || error.message
    //         );
    //         setPhotoError(
    //             error.response?.data?.message ||
    //             "Unable to delete profile photo."
    //         );
    //     }
    // };

    const handleDeletePhoto = async () => {
        try {
            const token = localStorage.getItem("token");
            const response = await axios.delete(
                `${config.apiUrl}/Users/DeleteProfilePhoto`,
                {
                    params: {
                        userId: userObjects.userId
                    },
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );
            if (response.data.success) {
                debugger;
                setPhotoPreview(null);
                setPhotoFile(null);
                setPhotoError("");
                setShowDeleteModal(false);
                window.dispatchEvent(
                    new CustomEvent("crm:profile-photo-updated", {
                        detail: { photoUrl: null }
                    })
                );
                showMessage(
                    "Profile photo deleted successfully!",
                    MESSAGE_TYPES.SUCCESS
                );
                await fetchProfileDetails();
            }
        } catch (error) {
            console.error("Delete profile photo failed:", error);
            showMessage(
                error.response?.data?.message ||
                "Unable to delete profile photo.",
                MESSAGE_TYPES.ERROR
            );
        }
    };
    const openDeleteConfirmation = () => {
        setShowDeleteModal(true);
    };

    const handleCancelDelete = () => {
        setShowDeleteModal(false);
    };

    const handleConfirmDelete = async () => {
        await handleDeletePhoto();
    };
    // const details = response.data.userDetails;

    // setUserObjects(details);
    // setAssignments(response.data.assignments || []);

    // if (details?.photoPath) {
    //     setPhotoPreview(
    //         `${config.apiUrl}/${details.photoPath}`
    //     );
    // } else {
    //     setPhotoPreview(null);
    // }

    //  useEffect(() => {
    //   // This runs only once on first render
    //   initializePhotoPreview();
    //   console.log("User Objects on first render:", userObjects);
    //   console.log("User on first render:", user);
    // }, []); // empty array means "run once"

    //  useEffect(()=>{
    //   fetchProfileDetails();
    //  },[]);

    // const initializePhotoPreview = () => {
    //   debugger;
    //   if (userObjects?.photoBase64) {
    //     console.log("Photo Base64 on first render:", userObjects.photoBase64);

    //     const ard = `data:${detectMimeType(userObjects.photoBase64)};base64,${userObjects.photoBase64}`;
    //     setPhotoPreview(ard);
    //     console.log("Photo preview set to: ", ard);
    //     // You can set state here if needed
    //     // setPhotoPreview(`data:image/jpeg;base64,${userObjects.PhotoBase64}`);
    //   }
    // };

    // Detect MIME type from base64 prefix
    //   const detectMimeType = (b64) => {
    // debugger;

    //     if (!b64) return "image/jpeg"; // default
    //     if (b64.startsWith("/9j/")) return "image/jpeg";
    //     if (b64.startsWith("iVBOR")) return "image/png";
    //     if (b64.startsWith("R0lG")) return "image/gif";
    //     if (b64.startsWith("PHN2Zy")) return "image/svg+xml";
    //     return "image/jpeg"; // fallback
    //   };
    // const setPhotoPreviewFunc= (preview) => {
    //   // This function can be used if you want to set photo preview state
    //   // Currently not used as photoPreviewSrc is derived directly
    // const ard = userObjects.photoBase64
    //     ? `data:${detectMimeType(userObjects.photoBase64)};base64,${userObjects.photoBase64}`
    //     : null;

    //     setPhotoPreview(ard);
    //     console.log("Photo preview set to: ", ard);
    // }

    const groupedAssignments = assignments.reduce((groups, item) => {
        const lastGroup = groups[groups.length - 1];
        if (lastGroup && lastGroup.contextTypeName === item.contextTypeName) {
            lastGroup.items.push(item);
        } else {
            groups.push({
                contextTypeName: item.contextTypeName,
                items: [item]
            });
        }
        return groups;
    }, []);
    const renderField = (label, value) => (
        <div className="flex flex-col w-full max-w-[250px]">
            <label className="text-sm font-semibold text-gray-700 mb-1">{label}</label>
            <div className="text-base text-gray-900 bg-gray-50 px-2 py-1 rounded-md border border-gray-200">{value || "-"}</div>
        </div>
    );
    // const photoPreview = user.userObj.PhotoBase64
    //   ? `data:image/jpeg;base64,${user.userObj.PhotoBase64}`
    //   : null;
    return (
        <div className="w-full h-full flex justify-center items-start bg-gray-100">
            <div className="w-full max-w-6xl bg-white shadow rounded-lg flex flex-col h-full">
                {/* Header - fixed at top */}
                <div className="flex items-center justify-between p-6 border-b">
                    <h2 className="text-2xl font-bold">My Profile</h2>
                    <button onClick={handleBack} className="bg-gray-400 text-white px-4 py-2 rounded hover:bg-gray-500">Back</button>
                </div>
                {/* Content - scrollable */}
                <div className="flex flex-col md:flex-row gap-4  mb-6">
                    {/* Photo */}
                    <div className="flex flex-col items-start w-full md:w-36 shrink-0 p-3">
                        <PhotoUploadComponent
                            photoSrc={photoPreviewSrc}
                            setPhotoFile={setPhotoFile}
                            setPhotoPreview={setPhotoPreview}
                            errorMsg={photoError}
                            setPhotoError={setPhotoError}
                            onDeletePhoto={openDeleteConfirmation}
                        />
                        <div className="mt-2 text-center">
                            <span className="font-semibold text-gray-700">User ID :</span>
                            <span className="ml-1 text-gray-600">{userObjects.userId}</span>
                        </div>
                    </div>
                    {/* User Details */}
                    <div className="flex-1 min-w-0">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {renderField("First Name", userObjects.firstName)}
                            {renderField("Middle Name", userObjects.middleName)}
                            {renderField("Last Name", userObjects.lastName)}
                            {renderField("Employee ID", userObjects.empId)}
                            {renderField("Gender", userObjects.gender)}
                            {renderField("Branch", userObjects.branchName)}
                            {renderField("Birth Date", userObjects.birthDate ? new Date(userObjects.birthDate).toLocaleDateString("en-GB") : "-")}
                            {renderField("Mobile No", userObjects.mobileNo)}
                            {renderField("Email ID", userObjects.emailId)}
                            {renderField("Personal Mobile No", userObjects.personalMobileNo)}
                            {renderField("Personal Email ID", userObjects.personalEmailId)}
                            {renderField("Desk ExtensionNo", userObjects.deskExtensionNo)}
                            {/* {renderField("Reporting Manager", userObjects.reportingManager)} */}
                            {/* {renderField("Role", userObjects.role)} */}
                            {/* {renderField("Department", userObjects.department)} */}
                            {renderField("Designation", userObjects.designation)}
                            {renderField("Date of Joining", userObjects.joiningDate ? new Date(userObjects.joiningDate).toLocaleDateString("en-GB") : "-")}
                            {renderField("Status", userObjects.status)}
                            {/* {renderField("Password", "********")} */}
                        </div>
                        <div className="col-span-full mt-4 pr-4">
                            <h2 className="text-2xs font-bold">Assignments :</h2> <br></br>
                            <table className="w-full border-collapse border border-gray-300 P-4">
                                {/* Table Heading */}
                                <thead className="bg-gray-100">
                                    <tr>
                                        <th className="border border-gray-300 px-3 py-2 text-left">Context Type</th>
                                        <th className="border border-gray-300 px-3 py-2 text-left">Department</th>
                                        <th className="border border-gray-300 px-3 py-2 text-left">Vertical</th>
                                        <th className="border border-gray-300 px-3 py-2 text-left">Role</th>
                                        <th className="border border-gray-300 px-3 py-2 text-left"> Reporting Manager</th>
                                    </tr>
                                </thead>
                                {/* Table Body */}
                                <tbody>
                                    {groupedAssignments.map((group, groupIndex) => (
                                        group.items.map((item, index) => (
                                            <tr key={`${groupIndex}-${index}`}>
                                                {/* Context Type - Display only once */}
                                                {index === 0 && (<td rowSpan={group.items.length} className="border border-gray-300 px-3 py-2 font-semibold align-middle"> {group.contextTypeName}</td>
                                                )}
                                                <td className="border border-gray-300 px-3 py-2">{item.departmentName || "-"}</td>
                                                <td className="border border-gray-300 px-3 py-2">{item.verticalName || "-"}</td>
                                                <td className="border border-gray-300 px-3 py-2">{item.roleName || "-"}</td>
                                                <td className="border border-gray-300 px-3 py-2">{item.reportingManagerNames?.length > 0 ? item.reportingManagerNames.join(", ") : item.reportingManagerName || "-"}</td>
                                            </tr>))
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
            {showDeleteModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    {/* <div className="bg-white p-6 rounded-lg shadow-lg w-96">

            <h2 className="text-lg font-bold mb-3">
                Delete Profile Photo
            </h2>

            <p className="text-gray-600 mb-5">
                Are you sure you want to delete your profile photo?
            </p>

            <div className="flex justify-end gap-3">

                <button
                    onClick={() => setShowDeleteModal(false)}
                    className="px-4 py-2 bg-gray-300 rounded"
                >
                    Cancel
                </button>

                <button
                    onClick={async () => {
                        setShowDeleteModal(false);
                        await handleDeletePhoto();
                    }}
                    className="px-4 py-2 bg-red-600 text-white rounded"
                >
                    Delete
                </button>

            </div>
                    </div> */}
                    <MessageBox
                        show={showDeleteModal}
                        type={MESSAGE_TYPES.QUESTION}
                        message="Are you sure you want to delete your profile photo?"
                        onClose={handleCancelDelete}
                        onConfirm={handleConfirmDelete}
                        confirmMode={true}
                    />
                </div>
            )}</div>
    );
}
