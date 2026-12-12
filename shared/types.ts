/** Whole Egyptian pounds throughout the storefront. Paymob uses piastres. */
export type Mode = 'demo' | 'paymob' | 'disabled'
export type ListingStatus = 'approved' | 'pending' | 'rejected' | 'archived'
export type StoreStatus = 'approved' | 'pending' | 'suspended'
export type Fulfillment = 'processing' | 'shipped' | 'completed'

export type Store = {
  id: string
  name: string
  description: string
  city: string
}
export type Listing = {
  id: string
  storeId: string
  name: string
  description: string
  image: string
  price: number
  stock: number
}
export type Product = Listing & { category: string }
export type Workshop = Listing & {
  startsAt: string
  location: string
  mapsUrl: string
}

export type Catalog = {
  products: Product[]
  workshops: Workshop[]
  stores: Store[]
  mode: Mode
  demo: boolean
}
export type Customer = {
  name: string
  email: string
  phone: string
  city: string
  address: string
}
export type CheckoutRequest = {
  items: { id: string; quantity: number; expectedPrice?: number; expectedStartsAt?: string }[]
  customer: Customer
  idempotencyKey: string
}
export type CheckoutResponse = {
  orderId: string
  token: string
  redirectUrl: string | null
  mode: 'demo' | 'paymob'
}
export type OrderItem = {
  id: string
  storeId: string
  kind: 'product' | 'workshop'
  name: string
  image: string
  price: number
  quantity: number
  fulfillment: Fulfillment
  startsAt?: string
  location?: string
  mapsUrl?: string
}
export type Order = {
  id: string
  createdAt: string
  status: 'paid' | 'pending' | 'failed' | 'expired' | 'refunded' | 'voided' | 'review'
  mode: 'demo' | 'paymob'
  customer: Customer
  items: OrderItem[]
  total: number
  paymobOrderId?: string
  transactionId?: string
}

export type ManagedStore = Store & { status: StoreStatus; email: string; revision: number }
export type PhotoMetadata = {
  width: number
  height: number
  bytes: number
  brightness: number
  contrast: number
  sharpness: number
  warnings: string[]
}
export type PhotoComment = {
  id: string
  image: string
  revision: number
  createdAt: string
  action: 'approved' | 'rejected' | 'comment'
  message: string
}
export type PhotoReview = {
  status: 'approved' | 'pending' | 'rejected'
  metadata: PhotoMetadata | null
  comments: PhotoComment[]
}
type Moderation = { status: ListingStatus; revision: number; photo: PhotoReview }
export type ManagedProduct = Product & Moderation
export type ManagedWorkshop = Workshop & Moderation
export type Dashboard = {
  user: { id: string; name: string; email: string; role: 'seller' | 'admin'; storeId: string | null }
  stores: ManagedStore[]
  products: ManagedProduct[]
  workshops: ManagedWorkshop[]
  orders: Order[]
  mode: Mode
  demo: boolean
}
