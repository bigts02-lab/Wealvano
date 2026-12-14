import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  ExternalLink,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { db } from '../../firebase';
import { DEFAULT_SITE_SETTINGS } from '../../data/catalogSeed';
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
  StoreCategoryConfig,
} from '../../types/store';
import { getEstimatedInventoryValue } from '../../utils/analytics';
import {
  buildFirestoreSiteSettingsPayload,
  formatGBP,
  getEffectivePrice,
  slugify,
} from '../../utils/commerce';
import { formatMoney } from '../../utils/currency';
import { exportProductsInventoryReport } from '../../utils/csvExport';
import { ResilientImage } from '../ResilientImage';
import { logAdminAction, uploadAdminImage } from './AdminShared';

export function AdminCatalogTabs({
  section,
  user,
  products,
  categories,
  firestoreProductIds,
  productMeta,
  movements,
  promoBanners,
  siteSettings,
  catalogFromFirestore,
  onRefreshCatalog,
  onReloadAdmin,
  onOpenRoute,
  showToast,
  productFormRequestKey,
}: {
  section: 'products' | 'categories' | 'collections' | 'inventory' | 'homepage_content' | 'banners';
  user: User;
  products: Product[];
  categories: StoreCategoryConfig[];
  firestoreProductIds: string[];
  productMeta: Record<string, ProductMetaRecord>;
  movements: InventoryMovement[];
  promoBanners: PromoBanner[];
  siteSettings: SiteSettings;
  catalogFromFirestore: boolean;
  onRefreshCatalog: () => Promise<void>;
  onReloadAdmin: () => Promise<void>;
  onOpenRoute: (route: string) => void;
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

  // Image preview lightbox
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null);

  // Category manager state
  const [categoryList, setCategoryList] = useState<StoreCategoryConfig[]>(categories);
  const [categoryViewMode, setCategoryViewMode] = useState<'list' | 'grid'>('list');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [savingCategories, setSavingCategories] = useState(false);
  const [categoryForm, setCategoryForm] = useState({
    key: '',
    label: '',
    description: '',
    image: '',
    noImage: false,
    displayOrder: '5',
    enabled: true,
    isSystem: false,
  });

  // Collection rename state
  const [renamingCollection, setRenamingCollection] = useState<string | null>(null);
  const [renameTargetValue, setRenameTargetValue] = useState('');
  const [savingCollectionRename, setSavingCollectionRename] = useState(false);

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

  useEffect(() => {
    setSettingsForm(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    setCategoryList(categories);
  }, [categories]);

  useEffect(() => {
    if (!stockAdjust.productId && products[0]?.id) {
      setStockAdjust((prev) => ({ ...prev, productId: products[0].id }));
    }
  }, [products, stockAdjust.productId]);

  useEffect(() => {
    if (productFormRequestKey && productFormRequestKey > 0) {
      openNewProductForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productFormRequestKey]);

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

  const renderLightbox = () =>
    previewImage ? (
      <div
        role="dialog"
        aria-label={`Image preview: ${previewImage.alt}`}
        onClick={() => setPreviewImage(null)}
        className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-xs flex items-center justify-center p-6"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative max-w-3xl w-full bg-neutral-950 border border-white/15 p-3 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            aria-label="Close image preview"
            className="absolute top-3 right-3 z-10 p-2 bg-black/80 text-white border border-white/25 hover:bg-white hover:text-neutral-950 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="max-h-[75vh] overflow-hidden bg-neutral-900 flex items-center justify-center">
            <ResilientImage
              src={previewImage.src}
              alt={previewImage.alt}
              className="max-h-[75vh] w-auto object-contain"
            />
          </div>
          <p className="text-xs text-neutral-300 mt-2.5 truncate font-mono">{previewImage.alt}</p>
        </div>
      </div>
    ) : null;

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
      const existsInFirestore = firestoreProductIds.includes(id);
      const safeDiscount =
        discountPrice !== null && !Number.isNaN(discountPrice) && discountPrice >= 0 && discountPrice <= price
          ? discountPrice
          : null;
      const safePriceNgn =
        priceNgn !== null && !Number.isNaN(priceNgn) && priceNgn > 0 ? priceNgn : null;
      const safeDiscountNgn =
        discountPriceNgn !== null && !Number.isNaN(discountPriceNgn) && discountPriceNgn >= 0
          ? discountPriceNgn
          : null;

      const payload = {
        sku: sku.slice(0, 40),
        name: name.slice(0, 120),
        slug: slug.slice(0, 120),
        category: (slugify(String(productForm.category)) || 'women') as CategoryKey,
        subcategory: (productForm.subcategory.trim() || 'Clothing').slice(0, 60),
        description: productForm.description.trim().slice(0, 2000),
        price,
        discountPrice: safeDiscount,
        priceNgn: safePriceNgn,
        discountPriceNgn: safeDiscountNgn,
        status: productForm.status,
        publishAt: productForm.status === 'scheduled' && productForm.publishAt ? productForm.publishAt : null,
        sizes: sizes.length > 0 ? sizes : ['M'],
        colorNames: colorNames.length > 0 ? colorNames : ['Black'],
        colorHexes: colorHexes.length > 0 ? colorHexes : ['#141414'],
        images: (productForm.images.length > 0
          ? productForm.images
          : ['/src/assets/images/wealvano_product_studio_1796976666910.jpg']
        ).slice(0, 8),
        stock,
        featured: productForm.featured,
        newArrival: productForm.newArrival,
        popularity: existing?.popularity || 85,
        collectionTag: productForm.collectionTag.trim().slice(0, 60),
        updatedAt: serverTimestamp(),
      };

      if (existsInFirestore) {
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
      showToast(editingProductId ? 'Product updated and live on store' : 'Product created and live on store');
    } catch (err) {
      console.error('Save product error:', err);
      showToast(err instanceof Error ? `Could not save product: ${err.message}` : 'Failed to save product');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductStatus = async (p: Product) => {
    const nextStatus: ProductPublishStatus = p.status === 'draft' ? 'active' : 'draft';
    try {
      const existsInFirestore = firestoreProductIds.includes(p.id);
      if (existsInFirestore) {
        await updateDoc(doc(db, 'products', p.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'products', p.id), {
          sku: p.sku,
          name: p.name,
          slug: p.slug,
          category: p.category,
          subcategory: p.subcategory,
          description: p.description,
          price: p.price,
          discountPrice: p.discountPrice ?? null,
          priceNgn: p.priceNgn ?? null,
          discountPriceNgn: p.discountPriceNgn ?? null,
          status: nextStatus,
          sizes: p.sizes,
          colorNames: p.colorNames,
          colorHexes: p.colorHexes,
          images: p.images,
          stock: p.stock,
          featured: p.featured,
          newArrival: p.newArrival,
          popularity: p.popularity,
          collectionTag: p.collectionTag || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await logAdminAction({
        actorEmail,
        action: 'product.status_toggled',
        entityType: 'product',
        entityId: p.id,
        summary: `${p.name} set to ${nextStatus}`,
      });
      await onRefreshCatalog();
      showToast(nextStatus === 'active' ? `${p.name} enabled on store` : `${p.name} hidden from store`);
    } catch (err) {
      console.error('Toggle product status error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to update product status');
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
      console.error('Delete product error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to delete product');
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
      if (firestoreProductIds.includes(target.id)) {
        await updateDoc(doc(db, 'products', target.id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'products', target.id), {
          sku: target.sku,
          name: target.name,
          slug: target.slug,
          category: target.category,
          subcategory: target.subcategory,
          description: target.description,
          price: target.price,
          discountPrice: target.discountPrice ?? null,
          priceNgn: target.priceNgn ?? null,
          discountPriceNgn: target.discountPriceNgn ?? null,
          status: target.status || 'active',
          sizes: target.sizes,
          colorNames: target.colorNames,
          colorHexes: target.colorHexes,
          images: target.images,
          stock: nextStock,
          featured: target.featured,
          newArrival: target.newArrival,
          popularity: target.popularity,
          collectionTag: target.collectionTag || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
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
      console.error('Adjust stock error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to adjust stock');
    }
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const nextCategories = categories.map((c) => {
        if (c.key === 'women') {
          return {
            ...c,
            image: settingsForm.womenBannerImage,
            description: settingsForm.womenBannerDescription,
          };
        }
        if (c.key === 'men') {
          return {
            ...c,
            image: settingsForm.menBannerImage,
            description: settingsForm.menBannerDescription,
          };
        }
        if (c.key === 'girls') {
          return {
            ...c,
            image: settingsForm.girlsBannerImage,
            description: settingsForm.girlsBannerDescription,
          };
        }
        if (c.key === 'boys') {
          return {
            ...c,
            image: settingsForm.boysBannerImage,
            description: settingsForm.boysBannerDescription,
          };
        }
        return c;
      });
      const payload = buildFirestoreSiteSettingsPayload(
        siteSettings,
        {
          ...settingsForm,
          categories: nextCategories,
          standardShippingRate: Number(settingsForm.standardShippingRate) || 0,
          expressShippingRate: Number(settingsForm.expressShippingRate) || 0,
          freeShippingThreshold: Number(settingsForm.freeShippingThreshold) || 0,
        },
        DEFAULT_SITE_SETTINGS
      );
      await setDoc(doc(db, 'siteSettings', 'main'), {
        ...payload,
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
      console.error('Save settings error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to save homepage settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const persistCategories = async (nextCategories: StoreCategoryConfig[], toastText: string) => {
    setSavingCategories(true);
    try {
      const normalized = [...nextCategories]
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((c, idx) => ({
          ...c,
          displayOrder: Number(c.displayOrder) || idx + 1,
        }));
      const women = normalized.find((c) => c.key === 'women');
      const men = normalized.find((c) => c.key === 'men');
      const girls = normalized.find((c) => c.key === 'girls');
      const boys = normalized.find((c) => c.key === 'boys');

      const payload = buildFirestoreSiteSettingsPayload(
        siteSettings,
        {
          categories: normalized,
          ...(women
            ? {
                ...(women.image ? { womenBannerImage: women.image } : {}),
                womenBannerDescription: women.description,
              }
            : {}),
          ...(men
            ? {
                ...(men.image ? { menBannerImage: men.image } : {}),
                menBannerDescription: men.description,
              }
            : {}),
          ...(girls
            ? {
                ...(girls.image ? { girlsBannerImage: girls.image } : {}),
                girlsBannerDescription: girls.description,
              }
            : {}),
          ...(boys
            ? {
                ...(boys.image ? { boysBannerImage: boys.image } : {}),
                boysBannerDescription: boys.description,
              }
            : {}),
        },
        DEFAULT_SITE_SETTINGS
      );

      await setDoc(doc(db, 'siteSettings', 'main'), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      setCategoryList(normalized);
      await logAdminAction({
        actorEmail,
        action: 'categories.updated',
        entityType: 'siteSettings',
        entityId: 'main',
        summary: toastText,
      });
      await onRefreshCatalog();
      showToast(toastText);
    } catch (err) {
      console.error('Save categories error:', err);
      showToast(err instanceof Error ? err.message : 'Failed to save categories');
    } finally {
      setSavingCategories(false);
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
      console.error('Save banner error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to save promotional banner');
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
      console.error('Toggle banner error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to update banner');
    }
  };

  const handleDeleteBanner = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'promoBanners', id));
      await onRefreshCatalog();
      showToast('Banner deleted');
    } catch (err) {
      console.error('Delete banner error:', err);
      showToast(err instanceof Error ? err.message : 'Unable to delete banner');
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
            {categories.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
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
                  Collection / Category
                </label>
                <select
                  id="prd-cat"
                  value={productForm.category}
                  onChange={(e) =>
                    setProductForm({ ...productForm, category: e.target.value as CategoryKey })
                  }
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.key} value={cat.key}>
                      {cat.label}{!cat.enabled ? ' (Hidden Category)' : ''}
                    </option>
                  ))}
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
                Product Images ({productForm.images.length}) — Click any photo to preview, replace, or set as primary cover
              </p>
              <div className="flex flex-wrap gap-3">
                {productForm.images.map((img, i) => (
                  <div
                    key={`${img}-${i}`}
                    className="w-28 border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-950 p-1.5 space-y-1.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewImage({ src: img, alt: `${productForm.name || 'Product'} photo ${i + 1}` })
                      }
                      aria-label={`Preview image ${i + 1}`}
                      className="relative w-full aspect-[3/4] block overflow-hidden group"
                    >
                      <ResilientImage src={img} alt="Preview" className="w-full h-full object-cover" />
                      <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <Eye className="w-4 h-4" />
                      </span>
                      {i === 0 && (
                        <span className="absolute top-1 left-1 bg-neutral-950 text-white px-1.5 py-0.5 text-[9px] uppercase tracking-wider">
                          Primary
                        </span>
                      )}
                    </button>
                    <div className="flex items-center justify-between gap-1 text-[10px] uppercase">
                      {i > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [img, ...productForm.images.filter((_, idx) => idx !== i)];
                            setProductForm({ ...productForm, images: next });
                          }}
                          className="inline-flex items-center gap-0.5 text-neutral-700 dark:text-neutral-300 hover:underline"
                          title="Set as main cover photo"
                        >
                          <Star className="w-2.5 h-2.5" />
                          <span>Primary</span>
                        </button>
                      ) : (
                        <span className="text-neutral-400">Cover</span>
                      )}
                      <label className="cursor-pointer underline text-neutral-700 dark:text-neutral-300">
                        <span>Replace</span>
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
                              setProductForm((prev) => ({
                                ...prev,
                                images: prev.images.map((item, idx) => (idx === i ? url : item)),
                              }));
                            }
                          }}
                        />
                      </label>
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
                          className="text-red-600 dark:text-red-400"
                        >
                          ×
                        </button>
                      )}
                    </div>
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
                <th className="p-3.5">Storefront</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filtered.map((p) => {
                const isLive = p.status !== 'draft';
                return (
                  <tr key={p.id} className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/30 transition-colors">
                    <td className="p-3.5">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEditProductForm(p)}
                          aria-label={`Edit ${p.name} photos`}
                          className="relative group shrink-0 w-11 h-14 overflow-hidden bg-neutral-100 border border-neutral-200 dark:border-neutral-700"
                        >
                          <ResilientImage
                            src={p.images[0]}
                            alt={p.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProductForm(p)}
                          className="text-left group"
                        >
                          <p className="font-medium group-hover:underline underline-offset-4">{p.name}</p>
                          <p className="text-[11px] text-neutral-500">{p.subcategory}</p>
                        </button>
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
                    <td className="p-3.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleProductStatus(p)}
                        className={`px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] border ${
                          isLive
                            ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20'
                            : 'border-neutral-300 text-neutral-500'
                        }`}
                      >
                        {isLive ? 'Live · Disable' : 'Hidden · Enable'}
                      </button>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        onClick={() => onOpenRoute(`/product/${p.slug}`)}
                        title="View piece on storefront"
                        className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.12em] text-neutral-600 dark:text-neutral-300 hover:underline underline-offset-4"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>View</span>
                      </button>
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
                );
              })}
            </tbody>
          </table>
        </div>
        {renderLightbox()}
      </div>
    );
  }

  // CATEGORIES (List + Cards View, Edit/Update, Reorder, Image-Optional)
  if (section === 'categories') {
    const openNewCategoryForm = () => {
      setEditingCategoryId(null);
      setCategoryForm({
        key: '',
        label: '',
        description: '',
        image: '',
        noImage: false,
        displayOrder: String(categoryList.length + 1),
        enabled: true,
        isSystem: false,
      });
      setCategoryFormOpen(true);
    };

    const openEditCategoryForm = (c: StoreCategoryConfig) => {
      setEditingCategoryId(c.id);
      setCategoryForm({
        key: c.key,
        label: c.label,
        description: c.description,
        image: c.image,
        noImage: !c.image,
        displayOrder: String(c.displayOrder),
        enabled: c.enabled,
        isSystem: Boolean(c.isSystem),
      });
      setCategoryFormOpen(true);
    };

    const handleMoveCategory = async (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= categoryList.length) return;
      const reordered = categoryList.slice();
      const [moved] = reordered.splice(index, 1);
      reordered.splice(target, 0, moved);
      const stamped = reordered.map((c, idx) => ({ ...c, displayOrder: idx + 1 }));
      await persistCategories(stamped, `Reordered categories list`);
    };

    const handleSaveCategory = async (e: React.FormEvent) => {
      e.preventDefault();
      const label = categoryForm.label.trim();
      const rawKey = slugify(categoryForm.key.trim() || label);
      if (!label || !rawKey) {
        showToast('Enter a valid category name');
        return;
      }

      if (!editingCategoryId && categoryList.some((c) => c.key === rawKey)) {
        showToast(`Category slug "${rawKey}" already exists`);
        return;
      }

      const resolvedImage = categoryForm.noImage ? '' : categoryForm.image.trim();

      const nextEntry: StoreCategoryConfig = {
        id: editingCategoryId || rawKey,
        key: editingCategoryId
          ? categoryList.find((c) => c.id === editingCategoryId)?.key || rawKey
          : rawKey,
        label,
        description: categoryForm.description.trim() || `${label} clothing collection`,
        image: resolvedImage,
        displayOrder: Number(categoryForm.displayOrder) || categoryList.length + 1,
        enabled: categoryForm.enabled,
        isSystem: categoryForm.isSystem,
      };

      const nextList = editingCategoryId
        ? categoryList.map((c) => (c.id === editingCategoryId ? nextEntry : c))
        : [...categoryList, nextEntry];

      await persistCategories(
        nextList,
        editingCategoryId ? `Updated ${label} category` : `Added ${label} category`
      );
      setCategoryFormOpen(false);
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400 font-medium">
              Storefront Merchandising
            </p>
            <h2 className="font-editorial text-2xl sm:text-3xl mt-1">Categories Manager</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Edit titles, reorder display sequence, toggle storefront visibility, or add new categories with or without artwork.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-1">
              <button
                type="button"
                onClick={() => setCategoryViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs uppercase tracking-[0.1em] transition-colors ${
                  categoryViewMode === 'list'
                    ? 'bg-indigo-600 text-white font-medium'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setCategoryViewMode('grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs uppercase tracking-[0.1em] transition-colors ${
                  categoryViewMode === 'grid'
                    ? 'bg-indigo-600 text-white font-medium'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
            </div>
            <button
              type="button"
              onClick={openNewCategoryForm}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium tracking-[0.14em] uppercase shadow-xs shadow-indigo-600/20"
            >
              <Plus className="w-4 h-4" />
              <span>Add Category</span>
            </button>
          </div>
        </div>

        {categoryFormOpen && (
          <form
            onSubmit={handleSaveCategory}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 space-y-5 shadow-xs"
          >
            <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800 pb-3">
              <h3 className="font-editorial text-2xl">
                {editingCategoryId ? `Edit Category · ${categoryForm.label}` : 'Create New Category'}
              </h3>
              <button
                type="button"
                onClick={() => setCategoryFormOpen(false)}
                className="text-xs uppercase tracking-[0.14em] text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  required
                  value={categoryForm.label}
                  onChange={(e) => {
                    const label = e.target.value;
                    setCategoryForm((prev) => ({
                      ...prev,
                      label,
                      ...(!editingCategoryId ? { key: slugify(label) } : {}),
                    }));
                  }}
                  placeholder="e.g. Footwear, Knitwear, Accessories..."
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  URL Key / Slug
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingCategoryId)}
                  value={categoryForm.key}
                  onChange={(e) => setCategoryForm({ ...categoryForm, key: slugify(e.target.value) })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm font-mono disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  min="1"
                  value={categoryForm.displayOrder}
                  onChange={(e) => setCategoryForm({ ...categoryForm, displayOrder: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500 mb-1">
                Category Description
              </label>
              <input
                type="text"
                value={categoryForm.description}
                onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                placeholder="Shown on homepage and collection cards"
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center bg-neutral-50/70 dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
              {!categoryForm.noImage && categoryForm.image.trim() ? (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewImage({
                      src: categoryForm.image,
                      alt: categoryForm.label || 'Category cover',
                    })
                  }
                  className="w-24 aspect-[3/4] rounded-lg bg-neutral-100 border border-neutral-200 dark:border-neutral-700 overflow-hidden shrink-0"
                >
                  <ResilientImage
                    src={categoryForm.image}
                    alt={categoryForm.label || 'Category'}
                    className="w-full h-full object-cover"
                  />
                </button>
              ) : (
                <div className="w-24 aspect-[3/4] rounded-lg bg-neutral-900 text-white border border-neutral-700 flex flex-col items-center justify-center p-2 text-center shrink-0">
                  <span className="font-editorial text-xl">
                    {(categoryForm.label || 'C').charAt(0).toUpperCase()}
                  </span>
                  <span className="text-[9px] uppercase tracking-[0.14em] text-neutral-400 mt-1">
                    Text Card
                  </span>
                </div>
              )}

              <div className="flex-1 w-full space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs uppercase tracking-[0.12em] text-neutral-500">
                    Category Artwork (Optional)
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={categoryForm.noImage}
                      onChange={(e) =>
                        setCategoryForm((prev) => ({
                          ...prev,
                          noImage: e.target.checked,
                          ...(e.target.checked ? { image: '' } : {}),
                        }))
                      }
                    />
                    <span>No image — render clean typographic card on storefront</span>
                  </label>
                </div>

                <input
                  type="text"
                  disabled={categoryForm.noImage}
                  placeholder="Optional image URL — or leave blank for a clean typographic card"
                  value={categoryForm.image}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, image: e.target.value, noImage: false })
                  }
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-xs font-mono disabled:opacity-50"
                />

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs uppercase cursor-pointer hover:border-indigo-500">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const url = await uploadAdminImage(f, user, showToast);
                        if (url) {
                          setCategoryForm((prev) => ({ ...prev, image: url, noImage: false }));
                        }
                      }}
                    />
                  </label>
                  {categoryForm.image && !categoryForm.noImage && (
                    <button
                      type="button"
                      onClick={() =>
                        setCategoryForm((prev) => ({ ...prev, image: '', noImage: true }))
                      }
                      className="text-xs uppercase tracking-[0.1em] text-neutral-500 hover:text-red-600 underline underline-offset-4"
                    >
                      Clear Image
                    </button>
                  )}
                  <label className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.12em] ml-auto">
                    <input
                      type="checkbox"
                      checked={categoryForm.enabled}
                      onChange={(e) =>
                        setCategoryForm({ ...categoryForm, enabled: e.target.checked })
                      }
                    />
                    <span>Visible on Storefront</span>
                  </label>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingCategories}
              className="px-7 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium tracking-[0.16em] uppercase disabled:opacity-50"
            >
              {savingCategories
                ? 'Saving...'
                : editingCategoryId
                ? 'Update Category'
                : 'Create Category'}
            </button>
          </form>
        )}

        {categoryViewMode === 'list' ? (
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto shadow-xs">
            <table className="w-full text-left text-xs sm:text-sm tabular-nums">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-800/40 text-[11px] uppercase text-neutral-500">
                  <th className="p-3.5">Order</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5">Description</th>
                  <th className="p-3.5">Styles &amp; Inventory</th>
                  <th className="p-3.5">Storefront</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {categoryList.map((c, idx) => {
                  const list = products.filter((p) => p.category === c.key);
                  const totalStock = list.reduce((s, p) => s + p.stock, 0);
                  const retailVal = list.reduce((s, p) => s + getEffectivePrice(p) * p.stock, 0);
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30 transition-colors"
                    >
                      <td className="p-3.5">
                        <div className="inline-flex items-center gap-1">
                          <span className="font-mono text-xs text-neutral-400 w-5">#{idx + 1}</span>
                          <button
                            type="button"
                            disabled={savingCategories || idx === 0}
                            onClick={() => void handleMoveCategory(idx, -1)}
                            aria-label={`Move ${c.label} up`}
                            className="p-1 rounded border border-neutral-200 dark:border-neutral-700 disabled:opacity-30 hover:border-indigo-500"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={savingCategories || idx === categoryList.length - 1}
                            onClick={() => void handleMoveCategory(idx, 1)}
                            aria-label={`Move ${c.label} down`}
                            className="p-1 rounded border border-neutral-200 dark:border-neutral-700 disabled:opacity-30 hover:border-indigo-500"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-3">
                          {c.image ? (
                            <button
                              type="button"
                              onClick={() => setPreviewImage({ src: c.image, alt: c.label })}
                              className="w-11 h-14 rounded-lg bg-neutral-100 border border-neutral-200 dark:border-neutral-700 overflow-hidden shrink-0"
                            >
                              <ResilientImage
                                src={c.image}
                                alt={c.label}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditCategoryForm(c)}
                              className="w-11 h-14 rounded-lg bg-neutral-900 text-white border border-neutral-700 flex items-center justify-center font-editorial text-lg shrink-0"
                              title="Text-only typographic category card"
                            >
                              {c.label.charAt(0).toUpperCase()}
                            </button>
                          )}
                          <div>
                            <button
                              type="button"
                              onClick={() => openEditCategoryForm(c)}
                              className="font-editorial text-lg text-neutral-950 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 text-left"
                            >
                              {c.label}
                            </button>
                            <p className="font-mono text-[11px] text-neutral-400">
                              /{c.key} {!c.image ? '· Text Card' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 max-w-xs">
                        <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-2">
                          {c.description || '—'}
                        </p>
                      </td>
                      <td className="p-3.5 text-xs">
                        <p className="font-medium">{list.length} Styles</p>
                        <p className="text-neutral-500">
                          {totalStock} Units · {formatGBP(retailVal)}
                        </p>
                      </td>
                      <td className="p-3.5">
                        <button
                          type="button"
                          disabled={savingCategories}
                          onClick={() => {
                            const updated = categoryList.map((item) =>
                              item.id === c.id ? { ...item, enabled: !item.enabled } : item
                            );
                            void persistCategories(
                              updated,
                              `${c.label} ${!c.enabled ? 'enabled' : 'disabled'}`
                            );
                          }}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-medium uppercase tracking-[0.12em] border ${
                            c.enabled
                              ? 'border-emerald-600/40 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30'
                              : 'border-neutral-300 dark:border-neutral-700 text-neutral-500'
                          }`}
                        >
                          {c.enabled ? 'Live · Disable' : 'Hidden · Enable'}
                        </button>
                      </td>
                      <td className="p-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditCategoryForm(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs uppercase tracking-[0.1em] hover:border-indigo-500 hover:text-indigo-600"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenRoute(`/shop?category=${c.key}`)}
                            title={`View ${c.label} on store`}
                            className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-indigo-600 hover:border-indigo-500"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                          {!c.isSystem && (
                            <button
                              type="button"
                              onClick={() => {
                                const updated = categoryList.filter((item) => item.id !== c.id);
                                void persistCategories(updated, `Removed category ${c.label}`);
                              }}
                              aria-label={`Delete ${c.label}`}
                              className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-red-600 dark:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {categoryList.map((c) => {
              const list = products.filter((p) => p.category === c.key);
              const totalStock = list.reduce((s, p) => s + p.stock, 0);
              const retailVal = list.reduce((s, p) => s + getEffectivePrice(p) * p.stock, 0);
              return (
                <div
                  key={c.id}
                  className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden flex flex-col shadow-xs"
                >
                  <div className="relative aspect-[4/3] bg-neutral-100 overflow-hidden group">
                    {c.image ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditCategoryForm(c)}
                          className="w-full h-full block"
                        >
                          <ResilientImage
                            src={c.image}
                            alt={c.label}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewImage({ src: c.image, alt: c.label })}
                          aria-label={`Preview ${c.label} artwork`}
                          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/75 text-white border border-white/20"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openEditCategoryForm(c)}
                        className="w-full h-full bg-gradient-to-br from-neutral-900 to-neutral-950 text-white p-4 flex flex-col items-center justify-center text-center"
                      >
                        <span className="font-editorial text-3xl">{c.label.charAt(0)}</span>
                        <span className="text-[10px] uppercase tracking-[0.16em] text-neutral-400 mt-1">
                          Text-Only Card
                        </span>
                      </button>
                    )}
                    <span
                      className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-[0.12em] ${
                        c.enabled
                          ? 'bg-neutral-950 text-white'
                          : 'bg-neutral-200 text-neutral-700'
                      }`}
                    >
                      {c.enabled ? 'Live' : 'Hidden'}
                    </span>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openEditCategoryForm(c)}
                          className="font-editorial text-2xl hover:underline underline-offset-4 text-left"
                        >
                          {c.label}
                        </button>
                        <span className="font-mono text-[10px] text-neutral-400">#{c.key}</span>
                      </div>
                      <p className="text-xs text-neutral-500 line-clamp-2 mt-1">{c.description}</p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 tabular-nums mt-2">
                        {list.length} Styles · {totalStock} Units · {formatGBP(retailVal)}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEditCategoryForm(c)}
                          className="uppercase tracking-[0.12em] underline underline-offset-4"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={savingCategories}
                          onClick={() => {
                            const updated = categoryList.map((item) =>
                              item.id === c.id ? { ...item, enabled: !item.enabled } : item
                            );
                            void persistCategories(
                              updated,
                              `${c.label} ${!c.enabled ? 'enabled' : 'disabled'}`
                            );
                          }}
                          className="uppercase tracking-[0.12em] underline underline-offset-4"
                        >
                          {c.enabled ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenRoute(`/shop?category=${c.key}`)}
                          title={`View ${c.label} on store`}
                          className="text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        {!c.isSystem && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = categoryList.filter((item) => item.id !== c.id);
                              void persistCategories(updated, `Removed category ${c.label}`);
                            }}
                            aria-label={`Delete ${c.label}`}
                            className="text-red-600 dark:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {renderLightbox()}
      </div>
    );
  }

  // COLLECTIONS (Interactive Rename + Quick Edit Items)
  if (section === 'collections') {
    const map = new Map<string, Product[]>();
    products.forEach((p) => {
      const tag = p.collectionTag?.trim() || 'Seasonal Core';
      const arr = map.get(tag) || [];
      arr.push(p);
      map.set(tag, arr);
    });

    const handleRenameCollection = async (oldTag: string, list: Product[]) => {
      const nextTag = renameTargetValue.trim();
      if (!nextTag || nextTag === oldTag) {
        setRenamingCollection(null);
        return;
      }
      setSavingCollectionRename(true);
      try {
        const batch = writeBatch(db);
        list.forEach((p) => {
          if (firestoreProductIds.includes(p.id)) {
            batch.update(doc(db, 'products', p.id), {
              collectionTag: nextTag.slice(0, 60),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(doc(db, 'products', p.id), {
              sku: p.sku,
              name: p.name,
              slug: p.slug,
              category: p.category,
              subcategory: p.subcategory,
              description: p.description,
              price: p.price,
              discountPrice: p.discountPrice ?? null,
              priceNgn: p.priceNgn ?? null,
              discountPriceNgn: p.discountPriceNgn ?? null,
              status: p.status || 'active',
              sizes: p.sizes,
              colorNames: p.colorNames,
              colorHexes: p.colorHexes,
              images: p.images,
              stock: p.stock,
              featured: p.featured,
              newArrival: p.newArrival,
              popularity: p.popularity,
              collectionTag: nextTag.slice(0, 60),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });
        await batch.commit();
        await onRefreshCatalog();
        setRenamingCollection(null);
        showToast(`Renamed collection "${oldTag}" to "${nextTag}"`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to rename collection');
      } finally {
        setSavingCollectionRename(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">Collections &amp; Edits</h2>
            <p className="text-xs text-neutral-500 mt-1">
              Click any piece thumbnail to inspect or rename collection groups across products.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenRoute('/collections')}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-neutral-300 dark:border-neutral-700 text-xs uppercase tracking-[0.14em]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Lookbook on Store</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from(map.entries()).map(([tag, list]) => (
            <div
              key={tag}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                {renamingCollection === tag ? (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={renameTargetValue}
                      onChange={(e) => setRenameTargetValue(e.target.value)}
                      className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      disabled={savingCollectionRename}
                      onClick={() => void handleRenameCollection(tag, list)}
                      className="px-3 py-1.5 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] uppercase"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingCollection(null)}
                      className="text-xs text-neutral-500"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <h3 className="font-editorial text-2xl">{tag}</h3>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingCollection(tag);
                          setRenameTargetValue(tag);
                        }}
                        className="text-xs uppercase tracking-[0.12em] underline underline-offset-4"
                      >
                        Rename
                      </button>
                      <span className="text-xs font-mono text-neutral-500">{list.length} items</span>
                    </div>
                  </>
                )}
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                Featured: {list.filter((p) => p.featured).length} · New Arrivals:{' '}
                {list.filter((p) => p.newArrival).length}
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                {list.slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreviewImage({ src: p.images[0], alt: p.name })}
                    className="inline-flex items-center gap-2 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-950 dark:hover:border-white px-2 py-1 transition-colors"
                  >
                    <ResilientImage
                      src={p.images[0]}
                      alt={p.name}
                      className="w-5 h-6 object-cover"
                    />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {renderLightbox()}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {(
            [
              { label: 'Hero Campaign Image', key: 'heroImage' },
              { label: 'Editorial Feature Image', key: 'editorialImage' },
              { label: 'Creative Collection Lineup Artwork', key: 'creativeCollectionImage' },
            ] as const
          ).map((entry) => (
            <div
              key={entry.key}
              className="border border-neutral-200 dark:border-neutral-800 p-4 flex gap-4 items-start"
            >
              <button
                type="button"
                onClick={() => setPreviewImage({ src: settingsForm[entry.key], alt: entry.label })}
                className="w-24 aspect-[4/3] bg-neutral-100 border border-neutral-200 dark:border-neutral-700 overflow-hidden shrink-0 group relative"
              >
                <ResilientImage
                  src={settingsForm[entry.key]}
                  alt={entry.label}
                  className="w-full h-full object-cover"
                />
                <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                  <Eye className="w-4 h-4" />
                </span>
              </button>
              <div className="flex-1 min-w-0 space-y-2">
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
                  <span>Upload Image</span>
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
            </div>
          ))}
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
            Collection Artwork (Women, Men, Girls, Boys — Click thumbnail to preview)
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
              <div
                key={entry.key}
                className="border border-neutral-200 dark:border-neutral-800 p-3 flex gap-3 items-start"
              >
                <button
                  type="button"
                  onClick={() => setPreviewImage({ src: settingsForm[entry.key], alt: entry.label })}
                  className="w-20 aspect-[3/4] bg-neutral-100 border border-neutral-200 dark:border-neutral-700 overflow-hidden shrink-0 relative group"
                >
                  <ResilientImage
                    src={settingsForm[entry.key]}
                    alt={entry.label}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <Eye className="w-4 h-4" />
                  </span>
                </button>
                <div className="flex-1 min-w-0 space-y-2">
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
        {renderLightbox()}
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
            <div className="border border-neutral-200 dark:border-neutral-800 p-3 flex gap-3 items-start">
              <button
                type="button"
                onClick={() =>
                  setPreviewImage({ src: bannerForm.desktopImage, alt: 'Desktop banner preview' })
                }
                className="w-24 aspect-[16/9] bg-neutral-100 border border-neutral-200 dark:border-neutral-700 overflow-hidden shrink-0"
              >
                <ResilientImage
                  src={bannerForm.desktopImage}
                  alt="Desktop preview"
                  className="w-full h-full object-cover"
                />
              </button>
              <div className="flex-1 min-w-0 space-y-2">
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
            </div>
            <div className="border border-neutral-200 dark:border-neutral-800 p-3 flex gap-3 items-start">
              <button
                type="button"
                onClick={() =>
                  setPreviewImage({ src: bannerForm.mobileImage, alt: 'Mobile banner preview' })
                }
                className="w-16 aspect-[3/4] bg-neutral-100 border border-neutral-200 dark:border-neutral-700 overflow-hidden shrink-0"
              >
                <ResilientImage
                  src={bannerForm.mobileImage}
                  alt="Mobile preview"
                  className="w-full h-full object-cover"
                />
              </button>
              <div className="flex-1 min-w-0 space-y-2">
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
              <button
                type="button"
                onClick={() => openEditBanner(b)}
                aria-label={`Edit banner ${b.headline}`}
                className="w-full sm:w-40 aspect-[16/9] bg-neutral-100 shrink-0 overflow-hidden group"
              >
                <ResilientImage
                  src={b.desktopImage}
                  alt={b.headline}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">
                  Order #{b.displayOrder} · {b.placement.toUpperCase()} · Transition: {b.transition} ·{' '}
                  {b.enabled ? 'Enabled' : 'Disabled'}
                </p>
                <button
                  type="button"
                  onClick={() => openEditBanner(b)}
                  className="font-editorial text-xl mt-0.5 truncate hover:underline underline-offset-4 text-left block max-w-full"
                >
                  {b.headline}
                </button>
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
      {renderLightbox()}
    </div>
  );
}
