export interface ApiResponse<T = any> {
  data: T;
  statusCode: number;
  message: string;
}

export interface VehicleImage {
  id: number;
  vehicleId: number;
  imageUrl: string;
  isPrimary: boolean;
  isMain?: boolean;
  displayOrder: number;
  createdAt?: string;
}

export interface Vehicle {
  id: number;
  name: string;
  description?: string;
  make: string;
  model: string;
  year: number;
  licensePlate: string;
  color?: string;
  passengerCapacity: number;
  luggageCapacity: number;
  pricePerHour: number;
  pricePerKm?: number;
  features?: string;
  isActive: boolean;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
  images: VehicleImage[];
}

export interface CreateVehicleRequest {
  name: string;
  description?: string;
  make: string;
  model: string;
  year: number;
  licensePlate: string;
  color?: string;
  passengerCapacity: number;
  luggageCapacity: number;
  pricePerHour: number;
  pricePerKm?: number;
  features?: string;
  isActive: boolean;
  isDefault: boolean;
}

export interface UpdateVehicleRequest {
  name: string;
  description?: string;
  make: string;
  model: string;
  year: number;
  licensePlate: string;
  color?: string;
  passengerCapacity: number;
  luggageCapacity: number;
  pricePerHour: number;
  pricePerKm?: number;
  features?: string;
  isActive: boolean;
  isDefault: boolean;
}

export interface UpdateVehicleStatusRequest {
  isActive: boolean;
}

export interface ServiceItem {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  description?: string;
  price?: number;
  imageUrl?: string;
  image?: string;
  fromLocation?: string;
  toLocation?: string;
  isActive: boolean;
  allowVehicleSelection: boolean;
  displayOrder: number;
  createdAt?: string;
  updatedAt?: string;
  totalBookings?: number;
  slug?: string;
  galleryJson?: string;
  pageContent?: string;
  buttonText?: string;
  translations?: Record<string, EntityTranslation>;
  durationHours?: number | null;
}

export interface CreateServiceRequest {
  name: string;
  description?: string;
  categoryId: number;
  price?: number;
  imageUrl?: string;
  fromLocation?: string;
  toLocation?: string;
  isActive: boolean;
  allowVehicleSelection: boolean;
  displayOrder: number;
  translations?: Record<string, EntityTranslation>;
  slug?: string;
  galleryJson?: string;
  durationHours?: number | null;
}

export interface UpdateServiceRequest {
  name: string;
  description?: string;
  categoryId: number;
  price?: number;
  imageUrl?: string;
  fromLocation?: string;
  toLocation?: string;
  isActive: boolean;
  allowVehicleSelection: boolean;
  displayOrder: number;
  translations?: Record<string, EntityTranslation>;
  slug?: string;
  galleryJson?: string;
  durationHours?: number | null;
}

export interface UpdateServiceStatusRequest {
  isActive: boolean;
}

export interface UpdateServiceDisplayOrderRequest {
  displayOrder: number;
}

export interface ServiceFilterQuery {
  categoryId?: number;
  category?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  allowVehicleSelection?: boolean;
  sortBy?: string;
  activeOnly?: boolean;
}

export interface EntityTranslation {
  name: string;
  description?: string;
  pageContent?: string;
  buttonText?: string;
}

export interface Category {
  id: number;
  name: string;
  description?: string;
  imageUrl?: string;
  image?: string;
  isActive: boolean;
  displayOrder: number;
  servicesCount?: number;
  createdAt?: string;
  updatedAt?: string;
  translations?: Record<string, EntityTranslation>;
}

export interface CreateCategoryRequest {
  name: string;
  description?: string;
  imageUrl?: string;
  isActive: boolean;
  displayOrder: number;
  translations?: Record<string, EntityTranslation>;
}

export interface UpdateCategoryRequest {
  name: string;
  description?: string;
  imageUrl?: string;
  isActive: boolean;
  displayOrder: number;
  translations?: Record<string, EntityTranslation>;
}

export interface UpdateCategoryStatusRequest {
  isActive: boolean;
}

export interface UpdateCategoryDisplayOrderRequest {
  displayOrder: number;
}

export interface WebsiteSetting {
  id: number;
  key: string;
  value: string;
  description?: string;
  group?: string;
}

export type RoleType = 'Admin' | 'Employee' | 'Customer';

export interface User {
  id: number;
  fullName: string;
  email: string;
  role: RoleType | string;
  phoneNumber?: string;
  avatarUrl?: string;
  token?: string;
}

export interface AuthResponse {
  token: string;
  userId?: number;
  fullName?: string;
  email?: string;
  role?: string;
  avatarUrl?: string;
  user?: User;
  expiresAt?: string;
}

export interface CustomerProfile {
  customerId: number;
  userId: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  firstName: string;
  lastName: string;
  address?: string;
  avatarUrl?: string;
  role: string;
  createdAt: string;
  totalBookings: number;
}

export interface UpdateProfileRequest {
  fullName?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber: string;
  address?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface UserItem {
  id: number;
  fullName: string;
  email: string;
  phoneNumber?: string;
  avatarUrl?: string;
  role: string;
  roleName?: string;
  isActive: boolean;
  createdAt: string;
}

export interface CreateUserRequest {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  role: string;
  isActive: boolean;
}

export interface UpdateUserRoleRequest {
  role: string;
}

export interface ToggleUserStatusRequest {
  isActive: boolean;
}

export type BookingStatusType = 'Pending' | 'Confirmed' | 'InProgress' | 'Completed' | 'Cancelled' | 'Rejected';

export interface BookingStatusHistory {
  id: number;
  status: number | string;
  statusName: string;
  notes?: string;
  changedBy?: string;
  createdAt: string;
}

export interface BookingRequestItem {
  quoteStatus?: 'None' | 'Sent' | 'Expired' | 'Confirmed' | 'Closed';
  quoteSentAt?: string;
  quoteExpiresAt?: string;
  customerConfirmedAt?: string;
  id: number;
  bookingReference: string;
  customerId?: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  serviceId: number;
  serviceName: string;
  categoryName?: string;
  vehicleId?: number;
  vehicleName?: string;
  vehicleLicensePlate?: string;
  pickupLocation: string;
  dropoffLocation: string;
  pickupDateTime: string;
  pickupDate?: string;
  pickupTime?: string;
  returnDateTime?: string;
  flightNumber?: string;
  numberOfPassengers: number;
  numberOfLuggage: number;
  specialNotes?: string;
  customerNotes?: string;
  estimatedPrice?: number;
  packageId?: number | null;
  packageName?: string | null;
  status: number | string;
  statusName: string;
  rejectionReason?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt?: string;
  statusHistories?: BookingStatusHistory[];
}

export interface PagedResult<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface BookingSearchFilter {
  search?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  bookingReference?: string;
  status?: number | string;
  serviceId?: number;
  vehicleId?: number;
  date?: string;
  fromDate?: string;
  toDate?: string;
  pageNumber?: number;
  pageSize?: number;
}

export interface UpdateBookingStatusRequest {
  status: number | string;
  notes?: string;
}

export interface AcceptBookingRequest {
  notes?: string;
  price?: number;
}

export interface RejectBookingRequest {
  rejectionReason?: string;
  reason?: string;
}

export interface CancelBookingRequest {
  cancellationReason?: string;
  reason?: string;
}

export interface CompleteBookingRequest {
  notes?: string;
}

export interface Review {
  id: number;
  userId?: number | null;
  authorName: string;
  authorEmail?: string | null;
  city?: string | null;
  rating: number;
  punctualityRating?: number;
  professionalismRating?: number;
  comfortRating?: number;
  safetyRating?: number;
  personalizedRating?: number;
  bookingRequestId?: number | null;
  bookingReference?: string | null;
  comment?: string | null;
  isApproved: boolean;
  createdAt: string;
  reviewedAt?: string | null;
  isGuest?: boolean;
}

export interface CreateReviewRequest {
  token?: string;
  punctualityRating: number;
  professionalismRating: number;
  comfortRating: number;
  safetyRating: number;
  personalizedRating: number;
  rating?: number;
  comment?: string;
  authorName?: string;
  city?: string;
}

export interface ReviewInvitation {
  id: number;
  token: string;
  reviewUrl: string;
  bookingRequestId?: number | null;
  bookingReference?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  isUsed: boolean;
  usedAt?: string | null;
  createdAt: string;
  createdByAdmin: boolean;
}

export interface ValidateReviewTokenResult {
  isValid: boolean;
  status?: string;
  message?: string;
  customerName?: string;
  customerEmail?: string;
  bookingReference?: string | null;
  bookingRequestId?: number | null;
}

export interface PackageTranslation {
  name: string;
  description?: string;
  content?: string;
}

export interface ServicePackage {
  imageUrl?: string | null;
  galleryJson?: string | null;
  id: number;
  serviceId: number;
  durationHours: number;
  displayOrder: number;
  isActive: boolean;
  name: string;
  description?: string;
  content?: string;
  translations?: Record<string, PackageTranslation>;
}

export interface SaveServicePackageRequest {
  /** gallery urls: left out = keep the current photos, empty list = remove them all */
  gallery?: string[];
  durationHours: number;
  displayOrder: number;
  isActive: boolean;
  translations: Record<string, PackageTranslation>;
}

export interface SendQuoteRequest {
  price?: number;
  notes?: string;
  language: 'en' | 'fr';
  sendEmail: boolean;
}

export interface SendQuoteResult {
  booking: BookingRequestItem;
  quoteUrl: string;
  emailSent: boolean;
  emailMessage: string;
  expiresAt: string;
}

export interface PublicQuote {
  bookingReference: string;
  customerFirstName: string;
  serviceName: string;
  packageName?: string | null;
  pickupLocation: string;
  dropoffLocation?: string | null;
  pickupDateTime: string;
  numberOfPassengers: number;
  price?: number | null;
  currency: string;
  state: 'ready' | 'expired' | 'confirmed' | 'closed';
  expiresAt?: string | null;
}
