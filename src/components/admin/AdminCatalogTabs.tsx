import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Plus, Trash2, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import type {
  BannerPlacement,
  BannerTransition,
  CategoryKey,
  InventoryMovement,
  Product,
  ProductMetaRecord,
  ProductPublishStatus,
  PromoBanner,
  SiteSettings,
} from '../../types/store';
import { getEstimatedInventoryValue } from '../../utils/analytics';
import { formatGBP, getEffectivePrice, slugify } from '../../utils/commerce';
import { formatMoney } from '../../utils/currency';
import { exportProductsInventoryReport } from '../../utils/csvExport';
import { ResilientImage } from '../ResilientImage';
import { logAdminAction, uploadAdminImage } from './AdminShared';

export function AdminCatalogTabs({
  section,
  user,
  products,
  productMeta,
  movements,
  promoBanners,
  siteSettings,
  catalogFromFirestore,
  onRefreshCatalog,
  onReloadAdmin,
  showToast,
  productFormRequestKey,
}: {
  section: 'products' | 'categories' | 'collections' | 'inventory' | 'homepage_content' | 'banners';
  user: User;
  products: Product[];
  productMeta: Record<string, ProductMetaRecord>;
  movements: InventoryMovement[];
  promoBanners: PromoBanner[];
  siteSettings: SiteSettings;
  catalogFromFirestore: boolean;
  onRefreshCatalog: () => Promise<void>;
  onReloadAdmin: () => Promise<void>;
  showToast: (msg: string) => void;
  productFormRequestKey?: number;
}) {
  const actorEmail = user.email || 'admin@wealvano.com';

  // Product editor state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productFormOpen, setProductFormOpen] = useState(Boolean(productFormRequestKey));
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState<'all' | CategoryKey>('all');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  const [productForm, setProductForm] = useState({
    sku: '',
    name: '',
    category: 'women' as CategoryKey,
    subcategory: 'Tailoring',
    description: '',
    price: '190',
    discountPrice: '',
    priceNgn: '',
    discountPriceNgn: '',
    costPrice: '',
    status: 'active' as ProductPublishStatus,
    publishAt: '',
    sizesText: 'XS, S, M, L',
    colorNamesText: 'Black, Charcoal',
    colorHexesText: '#141414, #3F3F46',
    images: ['/src/assets/images/wealvano_product_studio_1796976666910.jpg'],
    newImageUrl: '',
    stock: '15',
    featured: true,
    newArrival: true,
    collectionTag: 'Collection 01',
  });

  // Inventory movement state
  const [stockAdjust, setStockAdjust] = useState({
    productId: products[0]?.id || '',
    type: 'received' as InventoryMovement['type'],
    quantityDelta: '10',
    note: 'Restock arrival',
  });

  // Homepage siteSettings state
  const [settingsForm, setSettingsForm] = useState<SiteSettings>(siteSettings);
  const [savingSettings, setSavingSettings] = useState(false);

  // Promo banner CRUD state
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerFormOpen, setBannerFormOpen] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);
  const [bannerForm, setBannerForm] = useState({
    eyebrow: 'Collection 01 · Featured Edit',
    headline: 'Minimalist Proportions for Every Moment',
    description: 'Discover structured monochrome tailoring and contemporary layering pieces.',
    buttonText: 'EXPLORE COLLECTION',
    buttonTarget: '/shop',
    desktopImage: '/src/assets/images/wealvano_editorial_banner_1796976664753.jpg',
    mobileImage: '/assets/aistudio/C7AC0602-1C1F-4F0E-BDFE-2EBFB0F04630_d0bcd426.jpeg',
    transition: 'crossfade' as BannerTransition,
    placement: 'both' as BannerPlacement,
    startDate: '',
    endDate: '',
    displayOrder: '1',
    enabled: true,
  });

  const openNewProductForm = () => {
    setEditingProductId(null);
    setProductForm({
      sku: `WLV-${Math.floor(100 + Math.random() * 899)}`,
      name: '',
      category: 'women',
      subcategory: 'Tailoring',
      description: '',
      price: '180',
      discountPrice: '',
      priceNgn: '365000',
      discountPriceNgn: '',
      costPrice: '72',
      status: 'active',
      publishAt: '',
      sizesText: 'XS, S, M, L',
      colorNamesText: 'Black, Charcoal',
      colorHexesText: '#141414, #3F3F46',
      images: ['/src/assets/images/wealvano_product_studio_1796976666910.jpg'],
      newImageUrl: '',
      stock: '15',
      featured: false,
      newArrival: true,
      collectionTag: 'Collection 01',
    });
    setProductFormOpen(true);
  };

  const openEditProductForm = (p: Product) => {
    setEditingProductId(p.id);
    const meta = productMeta[p.id];
    setProductForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      subcategory: p.subcategory,
      description: p.description,
      price: String(p.price),
      discountPrice: p.discountPrice != null ? String(p.discountPrice) : '',
      priceNgn: p.priceNgn != null ? String(p.priceNgn) : '',
      discountPriceNgn: p.discountPriceNgn != null ? String(p.discountPriceNgn) : '',
      costPrice: meta?.costPrice != null ? String(meta.costPrice) : '',
      status: p.status || 'active',
      publishAt: p.publishAt || '',
      sizesText: p.sizes.join(', '),
      colorNamesText: p.colorNames.join(', '),
      colorHexesText: p.colorHexes.join(', '),
      images: p.images.length > 0 ? p.images : ['/src/assets/images/wealvano_product_studio_1796976666910.jpg'],
      newImageUrl: '',
      stock: String(p.stock),
      featured: p.featured,
      newArrival: p.newArrival,
      collectionTag: p.collectionTag || '',
    });
    setProductFormOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = productForm.name.trim();
    const sku = productForm.sku.trim();
    const price = Number(productForm.price);
    const discountPrice = productForm.discountPrice.trim() ? Number(productForm.discountPrice) : null;
    const priceNgn = productForm.priceNgn.trim() ? Math.round(Number(productForm.priceNgn)) : null;
    const discountPriceNgn = productForm.discountPriceNgn.trim()
      ? Math.round(Number(productForm.discountPriceNgn))
      : null;
    const stock = Math.max(0, Number(productForm.stock) || 0);
    const costVal = productForm.costPrice.trim() ? Number(productForm.costPrice) : null;

    if (!name || !sku || productForm.description.trim().length < 10 || Number.isNaN(price)) {
      showToast('Complete product name, SKU, price, and description (min 10 chars)');
      return;
    }

    const sizes = productForm.sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    const colorNames = productForm.colorNamesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    const rawHexes = productForm.colorHexesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const colorHexes = colorNames.map((_, idx) => rawHexes[idx] || '#141414');

    const id = editingProductId || `wlv-${slugify(sku)}-${Date.now().toString(36)}`;
    const slug = slugify(name) || id.toLowerCase();

    setSavingProduct(true);
    try {
      const existing = products.find((p) => p.id === id);
      const payload = {
        sku,
        name,
        slug,
        category: productForm.category,
        subcategory: productForm.subcategory.trim() || 'Clothing',
        description: productForm.description.trim(),
        price,
        discountPrice,
        priceNgn: priceNgn !== null && !Number.isNaN(priceNgn) && priceNgn > 0 ? priceNgn : null,
        discountPriceNgn:
          discountPriceNgn !== null && !Number.isNaN(discountPriceNgn) && discountPriceNgn >= 0
            ? discountPriceNgn
            : null,
        status: productForm.status,
        publishAt: productForm.status === 'scheduled' && productForm.publishAt ? productForm.publishAt : null,
        sizes: sizes.length > 0 ? sizes : ['M'],
        colorNames: colorNames.length > 0 ? colorNames : ['Black'],
        colorHexes: colorHexes.length > 0 ? colorHexes : ['#141414'],
        images: productForm.images.slice(0, 8),
        stock,
        featured: productForm.featured,
        newArrival: productForm.newArrival,
        popularity: existing?.popularity || 85,
        collectionTag: productForm.collectionTag.trim(),
        updatedAt: serverTimestamp(),
      };

      if (editingProductId && existing && catalogFromFirestore) {
        await updateDoc(doc(db, 'products', id), payload);
      } else {
        await setDoc(doc(db, 'products', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      if (costVal !== null && !Number.isNaN(costVal) && costVal >= 0) {
        await setDoc(doc(db, 'productMeta', id), {
          productId: id,
          costPrice: costVal,
          updatedAt: serverTimestamp(),
        });
      }

      await logAdminAction({
        actorEmail,
        action: editingProductId ? 'product.updated' : 'product.created',
        entityType: 'product',
        entityId: id,
        summary: `${editingProductId ? 'Updated' : 'Created'} ${name} (${sku}) at ${formatGBP(price)}`,
      });

      setProductFormOpen(false);
      await Promise.all([onRefreshCatalog(), onReloadAdmin()]);
      showToast(editingProductId ? 'Product updated' : 'Product added');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    try {
      await deleteDoc(doc(db, 'products', p.id));
      await logAdminAction({
        actorEmail,
        action: 'product.deleted',
        entityType: 'product',
        entityId: p.id,
        summary: `Removed ${p.name} (${p.sku})`,
      });
      await onRefreshCatalog();
      showToast('Product deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${p.id}`);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = products.find((p) => p.id === stockAdjust.productId);
    const qty = Number(stockAdjust.quantityDelta);
    if (!target || Number.isNaN(qty) || qty === 0) {
      showToast('Select a product and enter a non-zero quantity change');
      return;
    }
    const delta = stockAdjust.type === 'sold' ? -Math.abs(qty) : qty;
    const nextStock = Math.max(0, target.stock + delta);
    try {
      await updateDoc(doc(db, 'products', target.id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'inventoryMovements'), {
        productId: target.id,
        productName: target.name,
        sku: target.sku,
        type: stockAdjust.type,
        quantityDelta: delta,
        note: stockAdjust.note.trim() || `${stockAdjust.type} adjustment`,
        actorEmail,
        createdAt: serverTimestamp(),
      });
      await logAdminAction({
        actorEmail,
        action: 'inventory.adjusted',
        entityType: 'product',
        entityId: target.id,
        summary: `${target.sku} stock ${delta >= 0 ? '+' : ''}${delta} -> ${nextStock}`,
      });
      await Promise.all([onRefreshCatalog(), onReloadAdmin()]);
      showToast(`Stock updated to ${nextStock} units`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'inventoryMovements');
    }
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await setDoc(doc(db, 'siteSettings', 'main'), {
        ...siteSettings,
        ...settingsForm,
        standardShippingRate: Number(settingsForm.standardShippingRate) || 0,
        expressShippingRate: Number(settingsForm.expressShippingRate) || 0,
        freeShippingThreshold: Number(settingsForm.freeShippingThreshold) || 0,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        actorEmail,
        action: 'settings.homepage_updated',
        entityType: 'siteSettings',
        entityId: 'main',
        summary: 'Updated homepage campaign visuals & copy',
      });
      await onRefreshCatalog();
      showToast('Homepage settings saved');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteSettings/main');
    } finally {
      setSavingSettings(false);
    }
  };

  const openNewBannerForm = () => {
    setEditingBannerId(null);
    setBannerForm({
      eyebrow: 'Collection 01 · Seasonal Edit',
      headline: 'Tailored Monochrome Essentials',
      description: 'Contemporary outerwear, structured coats, and refined studio silhouettes.',
      buttonText: 'EXPLORE COLLECTION',
      buttonTarget: '/shop',
      desktopImage: '/src/assets/images/wealvano_editorial_banner_1796976664753.jpg',
      mobileImage: '/assets/aistudio/C7AC0602-1C1F-4F0E-BDFE-2EBFB0F04630_d0bcd426.jpeg',
      transition: 'crossfade',
      placement: 'both',
      startDate: '',
      endDate: '',
      displayOrder: String(promoBanners.length + 1),
      enabled: true,
    });
    setBannerFormOpen(true);
  };

  const openEditBanner = (b: PromoBanner) => {
    setEditingBannerId(b.id);
    setBannerForm({
      eyebrow: b.eyebrow || '',
      headline: b.headline,
      description: b.description || '',
      buttonText: b.buttonText,
      buttonTarget: b.buttonTarget,
      desktopImage: b.desktopImage,
      mobileImage: b.mobileImage,
      transition: b.transition,
      placement: b.placement,
      startDate: b.startDate || '',
      endDate: b.endDate || '',
      displayOrder: String(b.displayOrder),
      enabled: b.enabled,
    });
    setBannerFormOpen(true);
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerForm.headline.trim() || !bannerForm.desktopImage.trim()) {
      showToast('Headline and desktop image are required');
      return;
    }
    setSavingBanner(true);
    const id = editingBannerId || `wlv-banner-${Date.now().toString(36)}`;
    try {
      const payload = {
        eyebrow: bannerForm.eyebrow.trim(),
        headline: bannerForm.headline.trim(),
        description: bannerForm.description.trim(),
        buttonText: bannerForm.buttonText.trim() || 'SHOP NOW',
        buttonTarget: bannerForm.buttonTarget.trim() || '/shop',
        desktopImage: bannerForm.desktopImage.trim(),
        mobileImage: bannerForm.mobileImage.trim() || bannerForm.desktopImage.trim(),
        transition: bannerForm.transition,
        placement: bannerForm.placement,
        startDate: bannerForm.startDate.trim(),
        endDate: bannerForm.endDate.trim(),
        displayOrder: Number(bannerForm.displayOrder) || 1,
        enabled: bannerForm.enabled,
        updatedAt: serverTimestamp(),
      };
      if (editingBannerId && promoBanners.some((x) => x.id === editingBannerId)) {
        await setDoc(doc(db, 'promoBanners', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'promoBanners', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      await logAdminAction({
        actorEmail,
        action: editingBannerId ? 'banner.updated' : 'banner.created',
        entityType: 'promoBanner',
        entityId: id,
        summary: `${bannerForm.headline.trim()} (${bannerForm.placement})`,
      });
      setBannerFormOpen(false);
      await onRefreshCatalog();
      showToast('Promotional banner saved');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `promoBanners/${id}`);
    } finally {
      setSavingBanner(false);
    }
  };

  const handleToggleBanner = async (b: PromoBanner) => {
    try {
      await setDoc(doc(db, 'promoBanners', b.id), {
        eyebrow: b.eyebrow || '',
        headline: b.headline,
        description: b.description || '',
        buttonText: b.buttonText,
        buttonTarget: b.buttonTarget,
        desktopImage: b.desktopImage,
        mobileImage: b.mobileImage,
        transition: b.transition,
        placement: b.placement,
        startDate: b.startDate || '',
        endDate: b.endDate || '',
        displayOrder: b.displayOrder,
        enabled: !b.enabled,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await onRefreshCatalog();
      showToast(`Banner ${!b.enabled ? 'enabled' : 'disabled'}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `promoBanners/${b.id}`);
    }
  };

  const handleDeleteBanner = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'promoBanners', id));
      await onRefreshCatalog();
      showToast('Banner deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `promoBanners/${id}`);
    }
  };

  // PRODUCTS
  if (section === 'products') {
    const filtered = products.filter((p) => {
      if (productCatFilter !== 'all' && p.category !== productCatFilter) return false;
      if (productSearch.trim()) {
        const q = productSearch.toLowerCase();
        return `${p.name} ${p.sku} ${p.subcategory}`.toLowerCase().includes(q);
      }
      return true;
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Products Catalogue</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Manage active, draft, and scheduled items, pricing, and private wholesale cost bases.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportProductsInventoryReport(products, productMeta, movements, 'products')}
              className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={openNewProductForm}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.16em] uppercase"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-3">
          <input
            type="text"
            aria-label="Search products"
            placeholder="Search by name, SKU, or subcategory..."
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            className="flex-1 min-w-[200px] border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
          />
          <select
            aria-label="Filter by collection"
            value={productCatFilter}
            onChange={(e) => setProductCatFilter(e.target.value as 'all' | CategoryKey)}
            className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
          >
            <option value="all">All Collections</option>
            <option value="women">Women</option>
            <option value="men">Men</option>
            <option value="girls">Girls</option>
            <option value="boys">Boys</option>
          </select>
        </div>

        {productFormOpen && (
          <form
            onSubmit={handleSaveProduct}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-editorial text-2xl">
                {editingProductId ? 'Edit Product' : 'New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setProductFormOpen(false)}
                className="text-xs uppercase tracking-[0.14em] text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="prd-name" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Product Name
                </label>
                <input
                  id="prd-name"
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prd-sku" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  SKU
                </label>
                <input
                  id="prd-sku"
                  type="text"
                  required
                  value={productForm.sku}
                  onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="prd-cat" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Collection
                </label>
                <select
                  id="prd-cat"
                  value={productForm.category}
                  onChange={(e) =>
                    setProductForm({ ...productForm, category: e.target.value as CategoryKey })
                  }
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                >
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                  <option value="girls">Girls</option>
                  <option value="boys">Boys</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
              <div>
                <label htmlFor="prd-sub" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Subcategory
                </label>
                <input
                  id="prd-sub"
                  type="text"
                  required
                  value={productForm.subcategory}
                  onChange={(e) => setProductForm({ ...productForm, subcategory: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prd-price" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Retail (£)
                </label>
                <input
                  id="prd-price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={productForm.price}
                  onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prd-disc" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Sale (£)
                </label>
                <input
                  id="prd-disc"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Optional"
                  value={productForm.discountPrice}
                  onChange={(e) => setProductForm({ ...productForm, discountPrice: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prd-cost" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Cost Basis (£ Admin)
                </label>
                <input
                  id="prd-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Private cost"
                  value={productForm.costPrice}
                  onChange={(e) => setProductForm({ ...productForm, costPrice: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prd-stock" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Stock
                </label>
                <input
                  id="prd-stock"
                  type="number"
                  min="0"
                  required
                  value={productForm.stock}
                  onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 p-4">
              <div>
                <label htmlFor="prd-price-ngn" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Nigeria Store Retail Price (₦ NGN)
                </label>
                <input
                  id="prd-price-ngn"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Optional (auto-converts from £ if blank)"
                  value={productForm.priceNgn}
                  onChange={(e) => setProductForm({ ...productForm, priceNgn: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="prd-disc-ngn" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Nigeria Store Sale Price (₦ NGN)
                </label>
                <input
                  id="prd-disc-ngn"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Optional Naira sale price"
                  value={productForm.discountPriceNgn}
                  onChange={(e) => setProductForm({ ...productForm, discountPriceNgn: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label htmlFor="prd-status" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Publish Status
                </label>
                <select
                  id="prd-status"
                  value={productForm.status}
                  onChange={(e) =>
                    setProductForm({ ...productForm, status: e.target.value as ProductPublishStatus })
                  }
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                >
                  <option value="active">Active (Live)</option>
                  <option value="draft">Draft (Hidden)</option>
                  <option value="scheduled">Scheduled Release</option>
                </select>
              </div>
              <div>
                <label htmlFor="prd-pub" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Publish Date
                </label>
                <input
                  id="prd-pub"
                  type="datetime-local"
                  value={productForm.publishAt}
                  onChange={(e) => setProductForm({ ...productForm, publishAt: e.target.value })}
                  disabled={productForm.status !== 'scheduled'}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs disabled:opacity-50"
                />
              </div>
              <div>
                <label htmlFor="prd-tag" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Collection Tag
                </label>
                <input
                  id="prd-tag"
                  type="text"
                  value={productForm.collectionTag}
                  onChange={(e) => setProductForm({ ...productForm, collectionTag: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prd-sizes" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Sizes
                </label>
                <input
                  id="prd-sizes"
                  type="text"
                  value={productForm.sizesText}
                  onChange={(e) => setProductForm({ ...productForm, sizesText: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prd-colors" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Colour Names (comma-separated)
                </label>
                <input
                  id="prd-colors"
                  type="text"
                  value={productForm.colorNamesText}
                  onChange={(e) => setProductForm({ ...productForm, colorNamesText: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prd-hexes" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Colour Hexes (comma-separated)
                </label>
                <input
                  id="prd-hexes"
                  type="text"
                  value={productForm.colorHexesText}
                  onChange={(e) => setProductForm({ ...productForm, colorHexesText: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prd-desc" className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Description
              </label>
              <textarea
                id="prd-desc"
                rows={3}
                required
                value={productForm.description}
                onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.12em] text-neutral-500">
                Product Images ({productForm.images.length})
              </p>
              <div className="flex flex-wrap gap-3">
                {productForm.images.map((img, i) => (
                  <div key={i} className="relative w-20 aspect-[3/4] border border-neutral-200 dark:border-neutral-700 bg-neutral-100">
                    <ResilientImage src={img} alt="Preview" className="w-full h-full object-cover" />
                    {productForm.images.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setProductForm({
                            ...productForm,
                            images: productForm.images.filter((_, idx) => idx !== i),
                          })
                        }
                        aria-label="Remove product image"
                        className="absolute top-1 right-1 bg-neutral-950 text-white px-1.5 py-0.5 text-[10px]"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2 border border-neutral-300 dark:border-neutral-700 text-xs uppercase tracking-[0.12em] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingImage ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingImage(true);
                      const url = await uploadAdminImage(file, user, showToast);
                      setUploadingImage(false);
                      if (url) {
                        setProductForm((prev) => ({ ...prev, images: [...prev.images, url] }));
                      }
                    }}
                  />
                </label>
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <input
                    type="text"
                    placeholder="Or paste image URL..."
                    value={productForm.newImageUrl}
                    onChange={(e) => setProductForm({ ...productForm, newImageUrl: e.target.value })}
                    className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!productForm.newImageUrl.trim()) return;
                      setProductForm({
                        ...productForm,
                        images: [...productForm.images, productForm.newImageUrl.trim()],
                        newImageUrl: '',
                      });
                    }}
                    className="px-3 py-2 border border-neutral-300 dark:border-neutral-700 text-xs uppercase"
                  >
                    Add URL
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em]">
                <input
                  type="checkbox"
                  checked={productForm.featured}
                  onChange={(e) => setProductForm({ ...productForm, featured: e.target.checked })}
                />
                <span>Featured Product</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em]">
                <input
                  type="checkbox"
                  checked={productForm.newArrival}
                  onChange={(e) => setProductForm({ ...productForm, newArrival: e.target.checked })}
                />
                <span>New Arrival</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingProduct}
              className="px-7 py-3 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.18em] uppercase"
            >
              {savingProduct ? 'Saving...' : editingProductId ? 'Update Product' : 'Create Product'}
            </button>
          </form>
        )}

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm tabular-nums">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase text-neutral-500">
                <th className="p-3.5">Piece</th>
                <th className="p-3.5">SKU</th>
                <th className="p-3.5">Collection</th>
                <th className="p-3.5">Retail</th>
                <th className="p-3.5">Cost Basis</th>
                <th className="p-3.5">Stock</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5">
                    <div className="flex items-center gap-3">
                      <ResilientImage
                        src={p.images[0]}
                        alt={p.name}
                        className="w-10 h-12 object-cover bg-neutral-100 shrink-0"
                      />
                      <div>
                        <p className="font-medium">{p.name}</p>
                        <p className="text-[11px] text-neutral-500">{p.subcategory}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5 font-mono text-xs">{p.sku}</td>
                  <td className="p-3.5 capitalize">{p.category}</td>
                  <td className="p-3.5">
                    <div>
                      {formatGBP(getEffectivePrice(p))}
                      {p.discountPrice != null && p.discountPrice < p.price && (
                        <span className="text-[11px] text-neutral-400 line-through ml-1.5">
                          {formatGBP(p.price)}
                        </span>
                      )}
                    </div>
                    {typeof p.priceNgn === 'number' && p.priceNgn > 0 && (
                      <p className="text-[11px] text-neutral-500">
                        {formatMoney(p.discountPriceNgn ?? p.priceNgn, 'NGN')}
                      </p>
                    )}
                  </td>
                  <td className="p-3.5 font-mono text-xs text-neutral-500">
                    {productMeta[p.id]?.costPrice != null ? formatGBP(productMeta[p.id].costPrice) : '—'}
                  </td>
                  <td className="p-3.5">{p.stock}</td>
                  <td className="p-3.5 capitalize">{p.status || 'active'}</td>
                  <td className="p-3.5 text-right space-x-3">
                    <button
                      type="button"
                      onClick={() => openEditProductForm(p)}
                      className="text-xs uppercase tracking-[0.12em] underline underline-offset-4"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(p)}
                      aria-label={`Delete ${p.name}`}
                      className="text-red-600 dark:text-red-400 inline-flex items-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // CATEGORIES
  if (section === 'categories') {
    const cats: Array<{ key: CategoryKey; label: string }> = [
      { key: 'women', label: 'Women' },
      { key: 'men', label: 'Men' },
      { key: 'girls', label: 'Girls' },
      { key: 'boys', label: 'Boys' },
    ];
    return (
      <div className="space-y-6">
        <h2 className="font-editorial text-2xl sm:text-3xl">Categories</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cats.map((c) => {
            const list = products.filter((p) => p.category === c.key);
            const totalStock = list.reduce((s, p) => s + p.stock, 0);
            const retailVal = list.reduce((s, p) => s + getEffectivePrice(p) * p.stock, 0);
            const subcats = Array.from(new Set(list.map((p) => p.subcategory)));
            return (
              <div
                key={c.key}
                className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 space-y-3"
              >
                <p className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Category</p>
                <h3 className="font-editorial text-2xl">{c.label}</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 tabular-nums">
                  {list.length} Styles · {totalStock} Units · {formatGBP(retailVal)} Retail Value
                </p>
                <p className="text-[11px] text-neutral-500">{subcats.join(' · ') || 'No subcategories'}</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // COLLECTIONS
  if (section === 'collections') {
    const map = new Map<string, Product[]>();
    products.forEach((p) => {
      const tag = p.collectionTag?.trim() || 'Seasonal Core';
      const arr = map.get(tag) || [];
      arr.push(p);
      map.set(tag, arr);
    });
    return (
      <div className="space-y-6">
        <h2 className="font-editorial text-2xl sm:text-3xl">Collections & Edits</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from(map.entries()).map(([tag, list]) => (
            <div
              key={tag}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-2xl">{tag}</h3>
                <span className="text-xs font-mono text-neutral-500">{list.length} items</span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                Featured: {list.filter((p) => p.featured).length} · New Arrivals:{' '}
                {list.filter((p) => p.newArrival).length}
              </p>
              <div className="flex flex-wrap gap-2 text-xs text-neutral-500">
                {list.slice(0, 6).map((p) => (
                  <span key={p.id} className="border border-neutral-200 dark:border-neutral-800 px-2 py-1">
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // INVENTORY
  if (section === 'inventory') {
    const val = getEstimatedInventoryValue(products, productMeta);
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5);
    const outStock = products.filter((p) => p.stock <= 0);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Inventory & Stock Movements</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Track warehouse quantities, valuation, and stock movement ledger.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportProductsInventoryReport(products, productMeta, movements, 'inventory')}
            className="px-4 py-2.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs tracking-[0.14em] uppercase"
          >
            Export Inventory CSV
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Retail Stock Value</p>
            <p className="font-editorial text-3xl mt-1">{formatGBP(val.retailValue)}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Cost Stock Valuation</p>
            <p className="font-editorial text-3xl mt-1">{formatGBP(val.costValue)}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Low Stock (≤5)</p>
            <p className="font-editorial text-3xl mt-1">{lowStock.length}</p>
          </div>
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4">
            <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">Out of Stock</p>
            <p className="font-editorial text-3xl mt-1">{outStock.length}</p>
          </div>
        </div>

        <form
          onSubmit={handleAdjustStock}
          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div className="sm:col-span-2">
            <label htmlFor="inv-prod" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Product
            </label>
            <select
              id="inv-prod"
              value={stockAdjust.productId}
              onChange={(e) => setStockAdjust({ ...stockAdjust, productId: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name} ({p.stock} left)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inv-type" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Movement Type
            </label>
            <select
              id="inv-type"
              value={stockAdjust.type}
              onChange={(e) =>
                setStockAdjust({ ...stockAdjust, type: e.target.value as InventoryMovement['type'] })
              }
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
            >
              <option value="received">Received (+)</option>
              <option value="returned">Returned (+)</option>
              <option value="adjusted">Adjusted (+/-)</option>
              <option value="sold">Sold (-)</option>
            </select>
          </div>
          <div>
            <label htmlFor="inv-qty" className="block text-[11px] uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Quantity
            </label>
            <input
              id="inv-qty"
              type="number"
              required
              value={stockAdjust.quantityDelta}
              onChange={(e) => setStockAdjust({ ...stockAdjust, quantityDelta: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.14em] uppercase"
          >
            Update Stock
          </button>
          <div className="sm:col-span-5">
            <input
              type="text"
              aria-label="Stock movement note"
              placeholder="Movement note / supplier batch reference"
              value={stockAdjust.note}
              onChange={(e) => setStockAdjust({ ...stockAdjust, note: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
            />
          </div>
        </form>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5">
          <h3 className="font-editorial text-xl mb-3">Recent Inventory Movements</h3>
          {movements.length === 0 ? (
            <p className="text-xs text-neutral-500">No inventory movements logged yet.</p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs tabular-nums">
              {movements.slice(0, 20).map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-mono">{m.sku}</span> · {m.productName}
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      {m.note} · By {m.actorEmail || 'admin'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="uppercase font-mono">
                      {m.type} ({m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // HOMEPAGE CONTENT
  if (section === 'homepage_content') {
    return (
      <form
        onSubmit={handleSaveSiteSettings}
        className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 space-y-6"
      >
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl">Homepage & Editorial Settings</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Control hero campaign imagery, seasonal captions, and collection banners.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Hero Headline
            </label>
            <input
              type="text"
              value={settingsForm.heroHeadline}
              onChange={(e) => setSettingsForm({ ...settingsForm, heroHeadline: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Hero Season Caption
            </label>
            <input
              type="text"
              value={settingsForm.heroSeason}
              onChange={(e) => setSettingsForm({ ...settingsForm, heroSeason: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
            Hero Description
          </label>
          <textarea
            rows={2}
            value={settingsForm.heroDescription}
            onChange={(e) => setSettingsForm({ ...settingsForm, heroDescription: e.target.value })}
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500">
              Hero Image URL
            </label>
            <input
              type="text"
              value={settingsForm.heroImage}
              onChange={(e) => setSettingsForm({ ...settingsForm, heroImage: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
            <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 text-[11px] uppercase cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Hero Image</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const url = await uploadAdminImage(f, user, showToast);
                  if (url) setSettingsForm((prev) => ({ ...prev, heroImage: url }));
                }}
              />
            </label>
          </div>
          <div className="space-y-2">
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500">
              Editorial Feature Image URL
            </label>
            <input
              type="text"
              value={settingsForm.editorialImage}
              onChange={(e) => setSettingsForm({ ...settingsForm, editorialImage: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
            />
            <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 text-[11px] uppercase cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Feature Image</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const url = await uploadAdminImage(f, user, showToast);
                  if (url) setSettingsForm((prev) => ({ ...prev, editorialImage: url }));
                }}
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Editorial Headline
            </label>
            <input
              type="text"
              value={settingsForm.editorialHeadline}
              onChange={(e) => setSettingsForm({ ...settingsForm, editorialHeadline: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Creative Collection Title
            </label>
            <input
              type="text"
              value={settingsForm.creativeCollectionTitle}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, creativeCollectionTitle: e.target.value })
              }
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-4">
          <p className="text-xs uppercase tracking-[0.16em] text-neutral-500">
            Collection Artwork (Women, Men, Girls, Boys)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(
              [
                { label: 'Women Banner', key: 'womenBannerImage' },
                { label: 'Men Banner', key: 'menBannerImage' },
                { label: 'Girls Banner', key: 'girlsBannerImage' },
                { label: 'Boys Banner', key: 'boysBannerImage' },
              ] as const
            ).map((entry) => (
              <div key={entry.key} className="space-y-2">
                <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500">
                  {entry.label}
                </label>
                <input
                  type="text"
                  value={settingsForm[entry.key]}
                  onChange={(e) => setSettingsForm({ ...settingsForm, [entry.key]: e.target.value })}
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
                />
                <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 text-[11px] uppercase cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload {entry.label}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await uploadAdminImage(f, user, showToast);
                      if (url) setSettingsForm((prev) => ({ ...prev, [entry.key]: url }));
                    }}
                  />
                </label>
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={savingSettings}
          className="px-7 py-3 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.18em] uppercase"
        >
          {savingSettings ? 'Saving...' : 'Save Homepage Settings'}
        </button>
      </form>
    );
  }

  // PROMOTIONAL BANNERS
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl">Promotional Banner Slides</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Configure rotating editorial banners, desktop/mobile artwork, transitions, display order, and schedules.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewBannerForm}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.16em] uppercase"
        >
          <Plus className="w-4 h-4" />
          <span>Add Banner Slide</span>
        </button>
      </div>

      {bannerFormOpen && (
        <form
          onSubmit={handleSaveBanner}
          className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <h3 className="font-editorial text-2xl">
              {editingBannerId ? 'Edit Banner Slide' : 'New Promotional Banner'}
            </h3>
            <button
              type="button"
              onClick={() => setBannerFormOpen(false)}
              className="text-xs uppercase tracking-[0.14em] text-neutral-500"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Eyebrow Label
              </label>
              <input
                type="text"
                value={bannerForm.eyebrow}
                onChange={(e) => setBannerForm({ ...bannerForm, eyebrow: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Headline
              </label>
              <input
                type="text"
                required
                value={bannerForm.headline}
                onChange={(e) => setBannerForm({ ...bannerForm, headline: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
              Short Description
            </label>
            <textarea
              rows={2}
              value={bannerForm.description}
              onChange={(e) => setBannerForm({ ...bannerForm, description: e.target.value })}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Button Text
              </label>
              <input
                type="text"
                required
                value={bannerForm.buttonText}
                onChange={(e) => setBannerForm({ ...bannerForm, buttonText: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Destination Route
              </label>
              <input
                type="text"
                required
                value={bannerForm.buttonTarget}
                onChange={(e) => setBannerForm({ ...bannerForm, buttonTarget: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Transition Style
              </label>
              <select
                value={bannerForm.transition}
                onChange={(e) =>
                  setBannerForm({ ...bannerForm, transition: e.target.value as BannerTransition })
                }
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
              >
                <option value="crossfade">Crossfade</option>
                <option value="fade">Fade</option>
                <option value="slide">Slide</option>
                <option value="zoom">Gentle Zoom</option>
              </select>
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Placement
              </label>
              <select
                value={bannerForm.placement}
                onChange={(e) =>
                  setBannerForm({ ...bannerForm, placement: e.target.value as BannerPlacement })
                }
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs uppercase"
              >
                <option value="both">Home & Shop</option>
                <option value="shop">Shop Only</option>
                <option value="home">Home Only</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500">
                Desktop Banner Image
              </label>
              <input
                type="text"
                required
                value={bannerForm.desktopImage}
                onChange={(e) => setBannerForm({ ...bannerForm, desktopImage: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
              />
              <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 text-[11px] uppercase cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Desktop Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await uploadAdminImage(f, user, showToast);
                    if (url) setBannerForm((prev) => ({ ...prev, desktopImage: url }));
                  }}
                />
              </label>
            </div>
            <div className="space-y-2">
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500">
                Mobile Banner Image
              </label>
              <input
                type="text"
                required
                value={bannerForm.mobileImage}
                onChange={(e) => setBannerForm({ ...bannerForm, mobileImage: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono"
              />
              <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 text-[11px] uppercase cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Mobile Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await uploadAdminImage(f, user, showToast);
                    if (url) setBannerForm((prev) => ({ ...prev, mobileImage: url }));
                  }}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={bannerForm.startDate}
                onChange={(e) => setBannerForm({ ...bannerForm, startDate: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={bannerForm.endDate}
                onChange={(e) => setBannerForm({ ...bannerForm, endDate: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Display Order
              </label>
              <input
                type="number"
                min="1"
                value={bannerForm.displayOrder}
                onChange={(e) => setBannerForm({ ...bannerForm, displayOrder: e.target.value })}
                className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] pt-4">
              <input
                type="checkbox"
                checked={bannerForm.enabled}
                onChange={(e) => setBannerForm({ ...bannerForm, enabled: e.target.checked })}
              />
              <span>Banner Enabled</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingBanner}
            className="px-7 py-3 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs tracking-[0.18em] uppercase"
          >
            {savingBanner ? 'Saving...' : 'Save Banner'}
          </button>
        </form>
      )}

      <div className="space-y-4">
        {promoBanners
          .slice()
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map((b) => (
            <div
              key={b.id}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4"
            >
              <ResilientImage
                src={b.desktopImage}
                alt={b.headline}
                className="w-full sm:w-40 aspect-[16/9] object-cover bg-neutral-100 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">
                  Order #{b.displayOrder} · {b.placement.toUpperCase()} · Transition: {b.transition} ·{' '}
                  {b.enabled ? 'Enabled' : 'Disabled'}
                </p>
                <h3 className="font-editorial text-xl mt-0.5 truncate">{b.headline}</h3>
                <p className="text-xs text-neutral-500 truncate mt-0.5">{b.description}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleToggleBanner(b)}
                  className="text-xs uppercase tracking-[0.12em] underline underline-offset-4"
                >
                  {b.enabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  type="button"
                  onClick={() => openEditBanner(b)}
                  className="text-xs uppercase tracking-[0.12em] underline underline-offset-4"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteBanner(b.id)}
                  aria-label={`Delete banner ${b.headline}`}
                  className="text-red-600 dark:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
