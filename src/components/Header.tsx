import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Cake,
  ChevronDown,
  ChefHat,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Phone,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { CAKEPLUS_BRAND } from '../lib/cakeplusBrand';
import { isKitchenRole, type AppView, type UserProfile } from '../types/bakery';

interface HeaderProps {
  view: AppView;
  onNavigate: (view: AppView, category?: string) => void;
  userProfile: UserProfile | null;
  cartCount: number;
  unreadCount: number;
  onOpenNotifications: () => void;
  onSignOut: () => void;
}

export function Header({
  view,
  onNavigate,
  userProfile,
  cartCount,
  unreadCount,
  onOpenNotifications,
  onSignOut,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const isOwner = userProfile?.role === 'owner';
  const isKitchenOnly = isKitchenRole(userProfile?.role);
  const isKitchen = isKitchenOnly || isOwner;

  // Primary navigation: Home | About | Kitchen | Cakes | Products | Contact Us | Gallery
  const mainNavItems: { label: string; target: AppView; category?: string }[] = [
    { label: 'Home', target: 'store' },
    { label: 'About', target: 'about' },
    { label: 'Kitchen', target: 'our-kitchen' },
    { label: 'Cakes', target: 'cakes', category: 'All Cakes' },
    { label: 'Products', target: 'products', category: 'All Products' },
    { label: 'Contact Us', target: 'contact' },
    { label: 'Gallery', target: 'gallery' },
  ];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNav = (target: AppView, category?: string) => {
    onNavigate(target, category);
    setMobileOpen(false);
    setAccountMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#F4C4CF] shadow-xs">
      {/* Slim Top Contact Strip */}
      <div className="bg-[#E34F4D] text-white text-[11px] sm:text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-8 flex items-center justify-between gap-4">
          <p className="truncate font-medium">
            Pooluvapatti, Tiruppur · {CAKEPLUS_BRAND.hoursSummary}
          </p>
          <a
            href={CAKEPLUS_BRAND.phoneHref}
            className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0 hover:opacity-90"
          >
            <Phone className="w-3 h-3" />
            <span>{CAKEPLUS_BRAND.phoneDisplay}</span>
          </a>
        </div>
      </div>

      {/* Main Navigation Row */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-4">
        {/* Authentic Cake+ Logo */}
        <button
          onClick={() => handleNav('store')}
          className="flex items-center shrink-0 cursor-pointer"
          aria-label="Cake Plus Home"
        >
          <img
            src={CAKEPLUS_BRAND.logoUrl}
            alt="Cake Plus logo"
            referrerPolicy="no-referrer"
            className="h-10 sm:h-11 w-auto object-contain"
          />
        </button>

        {/* Primary Nav */}
        <nav className="hidden lg:flex items-center gap-7 text-[15px] font-medium text-[#303030]">
          {mainNavItems.map((item) => {
            const active =
              view === item.target || (item.target === 'cakes' && view === 'catalog');
            return (
              <button
                key={item.target}
                onClick={() => handleNav(item.target, item.category)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-200 ease-out cursor-pointer ${
                  active ? 'text-[#E34F4D] font-semibold' : 'hover:text-[#E34F4D]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#E34F4D]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Utilities & Role Access */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => handleNav('custom-cake')}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
              view === 'custom-cake'
                ? 'bg-[#FFF0F3] text-[#E34F4D] border-[#E34F4D]'
                : 'bg-[#FFF7F8] text-[#303030] border-[#F4C4CF] hover:border-[#E34F4D] hover:text-[#E34F4D]'
            }`}
          >
            <Cake className="w-3.5 h-3.5 text-[#E34F4D]" />
            <span>Custom Cake</span>
          </button>

          {userProfile && (
            <button
              onClick={onOpenNotifications}
              aria-label="Notifications"
              className="relative p-2 text-[#4A4A4A] hover:text-[#E34F4D] rounded-xl hover:bg-[#FFF0F3] transition-colors cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E34F4D] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          )}

          <button
            onClick={() => handleNav('cart')}
            aria-label="Shopping Cart"
            className="relative p-2 text-[#4A4A4A] hover:text-[#E34F4D] rounded-xl hover:bg-[#FFF0F3] transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-[18px] h-[18px]" />
            {cartCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E34F4D] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </button>

          {userProfile ? (
            <div className="relative" ref={accountMenuRef}>
              <button
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#303030] bg-white border border-[#F4C4CF] rounded-xl hover:border-[#E34F4D] transition-colors whitespace-nowrap cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[#E34F4D]" />
                <span className="max-w-[96px] truncate">{userProfile.name.split(' ')[0]}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#6E6E6E] transition-transform ${
                    accountMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-[#F4C4CF] rounded-2xl shadow-lg py-2 z-50">
                  <div className="px-4 py-2 border-b border-[#FFDBE2]">
                    <p className="text-xs font-semibold text-[#303030] truncate">
                      {userProfile.name}
                    </p>
                    <p className="text-[11px] text-[#E34F4D] capitalize font-medium">
                      {isKitchenOnly ? 'Kitchen Staff' : `${userProfile.role} account`}
                    </p>
                  </div>
                  {isOwner ? (
                    <>
                      <button
                        onClick={() => handleNav('owner', 'overview')}
                        className="w-full px-4 py-2 text-left text-xs font-semibold text-[#E34F4D] hover:bg-[#FFF7F8] flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        Owner Dashboard
                      </button>
                      <button
                        onClick={() => handleNav('owner', 'products')}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        Products &amp; Custom Options
                      </button>
                      <button
                        onClick={() => handleNav('owner', 'kitchen')}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <ChefHat className="w-3.5 h-3.5" />
                        Staff Management
                      </button>
                      <button
                        onClick={() => handleNav('owner', 'reports')}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        Broadcasts &amp; Reports
                      </button>
                    </>
                  ) : (
                    <>
                      {isKitchen && (
                        <button
                          onClick={() => handleNav('kitchen')}
                          className="w-full px-4 py-2 text-left text-xs font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <ChefHat className="w-3.5 h-3.5" />
                          Kitchen Dashboard
                        </button>
                      )}
                      {!isKitchenOnly && (
                        <button
                          onClick={() => handleNav('orders')}
                          className="w-full px-4 py-2 text-left text-xs font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <Package className="w-3.5 h-3.5" />
                          My Orders &amp; Tracking
                        </button>
                      )}
                      {!isKitchenOnly && (
                        <button
                          onClick={() => handleNav('account')}
                          className="w-full px-4 py-2 text-left text-xs font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] flex items-center gap-2.5 cursor-pointer transition-colors"
                        >
                          <User className="w-3.5 h-3.5" />
                          Profile &amp; Addresses
                        </button>
                      )}
                    </>
                  )}
                  <div className="border-t border-[#FFDBE2] mt-1 pt-1">
                    <button
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-4 py-2 text-left text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => handleNav('login')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#E34F4D] rounded-xl hover:bg-[#c93e3c] transition-colors duration-200 ease-out whitespace-nowrap cursor-pointer shadow-xs"
            >
              Log In
            </button>
          )}

          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            className="lg:hidden p-2 text-[#4A4A4A] hover:text-[#E34F4D] rounded-xl hover:bg-[#FFF0F3] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#F4C4CF] bg-white shadow-md">
          <div className="px-4 py-3 space-y-1">
            {mainNavItems.map((item) => {
              const active =
                view === item.target || (item.target === 'cakes' && view === 'catalog');
              return (
                <button
                  key={item.target}
                  onClick={() => handleNav(item.target, item.category)}
                  className={`w-full text-left px-3 py-2.5 text-sm font-medium rounded-xl transition-colors duration-150 ease-out cursor-pointer ${
                    active
                      ? 'bg-[#FFF0F3] text-[#E34F4D] font-semibold'
                      : 'text-[#303030] hover:bg-[#FFF7F8] hover:text-[#E34F4D]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              onClick={() => handleNav('custom-cake')}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-[#E34F4D] hover:bg-[#FFF7F8] rounded-xl cursor-pointer flex items-center gap-2"
            >
              <Cake className="w-4 h-4" />
              Custom Cake Studio
            </button>
            {userProfile ? (
              <div className="border-t border-[#FFDBE2] pt-2 mt-2 space-y-1">
                {isOwner ? (
                  <>
                    <button
                      onClick={() => handleNav('owner', 'overview')}
                      className="w-full text-left px-3 py-2 text-sm font-semibold text-[#E34F4D] hover:bg-[#FFF7F8] rounded-xl cursor-pointer flex items-center gap-2"
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      Owner Dashboard
                    </button>
                    <button
                      onClick={() => handleNav('owner', 'products')}
                      className="w-full text-left px-3 py-2 text-sm font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] rounded-xl cursor-pointer flex items-center gap-2"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      Products &amp; Custom Options
                    </button>
                    <button
                      onClick={() => handleNav('owner', 'kitchen')}
                      className="w-full text-left px-3 py-2 text-sm font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] rounded-xl cursor-pointer flex items-center gap-2"
                    >
                      <ChefHat className="w-4 h-4" />
                      Staff Management
                    </button>
                    <button
                      onClick={() => handleNav('owner', 'reports')}
                      className="w-full text-left px-3 py-2 text-sm font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] hover:text-[#E34F4D] rounded-xl cursor-pointer flex items-center gap-2"
                    >
                      <BarChart3 className="w-4 h-4" />
                      Broadcasts &amp; Reports
                    </button>
                  </>
                ) : (
                  <>
                    {isKitchen && (
                      <button
                        onClick={() => handleNav('kitchen')}
                        className="w-full text-left px-3 py-2 text-sm font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] rounded-xl cursor-pointer"
                      >
                        Kitchen Dashboard
                      </button>
                    )}
                    {!isKitchenOnly && (
                      <button
                        onClick={() => handleNav('orders')}
                        className="w-full text-left px-3 py-2 text-sm font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] rounded-xl cursor-pointer"
                      >
                        My Orders &amp; Tracking
                      </button>
                    )}
                    {!isKitchenOnly && (
                      <button
                        onClick={() => handleNav('account')}
                        className="w-full text-left px-3 py-2 text-sm font-medium text-[#4A4A4A] hover:bg-[#FFF7F8] rounded-xl cursor-pointer"
                      >
                        Profile &amp; Addresses
                      </button>
                    )}
                  </>
                )}
                <div className="border-t border-[#FFDBE2] pt-2 mt-2">
                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      onSignOut();
                    }}
                    className="w-full text-left px-3 py-2 text-sm font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-xl cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => handleNav('login')}
                className="w-full text-left px-3 py-2.5 text-sm font-semibold text-[#E34F4D] hover:bg-[#FFF7F8] rounded-xl cursor-pointer"
              >
                Log In / Register
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
