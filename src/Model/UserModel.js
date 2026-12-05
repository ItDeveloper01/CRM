// Function to return a fresh empty lead object
export function getEmptyUserObj() {
  // This ensures you always get a new copy
  return { ...UserObject };
}

export const getEmptyAssignment = () => ({
  contextTypeId:0,
  departmentId: 0,
  verticalId: 0,
  roleId: 0,
  
  // NEW
  reportingManagerIds: [],

  isDefaultView: false
});

export const UserObject = {
  userId: null,          // Unique user ID
  empId: "",           // Employee ID
  firstName: "",
  middleName: "",
  lastName: "",
  birthDate: null,       // ISO date string "YYYY-MM-DD"
  mobileNo: "",
  emailId: "",
  personalMobileNo: "",
  personalEmailId: "",
  mobileCountryCode:"",
  address: "",
  gender: "",            // "Male"/"Female"/"Other"

  role: 0,              // e.g., "Admin", "User"
  department: 0,    // Department ID
  branch: 0,
  designation: "",
  reportingManager: "",
  reportingManagerList: [], // list of possible managers based on dept/role
  assignments: [
    getEmptyAssignment()
  ],
  password: "",          // hashed/encrypted password
  createdBy: "",         // ID of creator
  createdAt: new Date().toISOString(),  // ISO datetime
  updatedAt: new Date().toISOString(),
  joiningDate: null,   // ISO date string "YYYY-MM-DD"
  status: "Active",
  // Optional UI/API-only fields (NotMapped)
  notes: "",             // any internal notes
  isActive: true,         // toggle user active/inactive
  photo: null,
  photoBase64: "",      // base64 string for photo upload

  broadCastHistory: [],
  notifications: [],

  isUpdatepasword: false, // to check password update or not
  selectedDepartmentList: [],  // to store department list
};

