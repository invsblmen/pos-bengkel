import React, { useState, useRef, useEffect } from 'react'
import { Menu, Transition } from '@headlessui/react'
import { usePage } from '@inertiajs/react'
import { IconLogout } from '@tabler/icons-react'
import { useForm } from '@inertiajs/react'
import MenuLink from '@/Utils/Menu'
import LinkItem from './LinkItem'
import LinkItemDropdown from './LinkItemDropdown'
export default function AuthDropdown({ auth, isMobile }) {

    // define usefrom
    const { post } = useForm();
    // define url from usepage
    const { url } = usePage();

    // define state isToggle
    const [isToggle, setIsToggle] = useState(false);
    // define state isOpen
    const [isOpen, setIsOpen] = useState(false);
    // define ref dropdown
    const dropdownRef = useRef(null);

    // define method handleClickOutside
    const handleClickOutside = (event) => {
        if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
            setIsToggle(false);
        }
    };

    // get menu from utils
    const menuNavigation = MenuLink();

    // define useEffect
    useEffect(() => {
        // add event listener
        window.addEventListener("mousedown", handleClickOutside);

        // remove event listener
        return () => {
            window.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    // define function logout
    const logout = async (e) => {
        e.preventDefault();

        post(route('logout'));
    }

    // Identitas dari props auth yang sudah ada; relasi roles ikut termuat
    // saat permissions dibaca di middleware, tanpa query tambahan.
    const roleNames = (auth.user.roles || []).map((role) => role.name).filter(Boolean);

    return (
        <>
            {isMobile === false ?
                <Menu className='relative z-10' as="div">
                    <Menu.Button className='flex items-center rounded-full focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-500/40' aria-label={`Menu profil ${auth.user.name}`} title={auth.user.name}>
                        <img src={auth.user.avatar ? auth.user.avatar : "https://ui-avatars.com/api/?name=" + auth.user.name} alt={auth.user.name} className='w-10 h-10 rounded-full' />
                    </Menu.Button>
                    <Transition
                        enter="transition duration-100 ease-out"
                        enterFrom="transform scale-95 opacity-0"
                        enterTo="transform scale-100 opacity-100"
                        leave="transition duration-75 ease-out"
                        leaveFrom="transform scale-100 opacity-100"
                        leaveTo="transform scale-95 opacity-0"
                    >
                        <Menu.Items className='absolute rounded-xl w-64 border border-slate-200 shadow-lg mt-2 right-0 z-100 bg-white dark:bg-slate-900 dark:border-slate-800'>
                            <div className='flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800'>
                                <img src={auth.user.avatar ? auth.user.avatar : "https://ui-avatars.com/api/?name=" + auth.user.name} alt={auth.user.name} className='w-10 h-10 shrink-0 rounded-full' />
                                <div className='min-w-0'>
                                    <div className='truncate text-sm font-semibold text-slate-900 dark:text-slate-50' title={auth.user.name}>
                                        {auth.user.name}
                                    </div>
                                    {roleNames.length > 0 && (
                                        <div className='truncate text-xs font-medium capitalize text-slate-600 dark:text-slate-300' title={roleNames.join(', ')}>
                                            {roleNames.join(', ')}
                                        </div>
                                    )}
                                    <div className='truncate text-xs text-slate-500 dark:text-slate-400' title={auth.user.email}>
                                        {auth.user.email}
                                    </div>
                                </div>
                            </div>
                            <div className='p-1.5'>
                                <Menu.Item>
                                    <button onClick={logout} className='flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'>
                                        <IconLogout strokeWidth={'1.5'} size={'20'} />
                                        Logout
                                    </button>
                                </Menu.Item>
                            </div>
                        </Menu.Items>
                    </Transition>
                </Menu>
                :
                <div ref={dropdownRef}>
                    <button className="flex items-center group" onClick={() => setIsToggle(!isToggle)}>
                        <img src={auth.user.avatar ? auth.user.avatar : "https://ui-avatars.com/api/?name=" + auth.user.name} alt={auth.user.name} className='w-10 h-10 rounded-full' />
                    </button>
                    <div className={`${isToggle ? 'translate-x-0 opacity-100' : '-translate-x-full'} fixed top-0 left-0 z-50 w-[300px] h-full transition-transform duration-300 ease-out border-r border-slate-200 bg-white dark:bg-slate-950 dark:border-slate-800`}>
                        <div className="flex justify-center items-center px-6 py-2 h-16">
                            <div className="text-2xl font-bold text-center leading-loose tracking-wider text-slate-900 dark:text-slate-200">
                                KASIR
                            </div>
                        </div>
                        <div className="w-full p-3 flex items-center gap-4 border-b border-t dark:bg-slate-950/50 dark:border-slate-900">
                            <img
                                src={auth.user.avatar ? auth.user.avatar : "https://ui-avatars.com/api/?name=" + auth.user.name}
                                alt={auth.user.name}
                                className="w-12 h-12 rounded-full"
                            />
                            <div className="flex flex-col gap-0.5">
                                <div className="text-sm font-semibold capitalize text-slate-700 dark:text-slate-50">
                                    {auth.user.name}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                    {auth.user.email}
                                </div>
                            </div>
                        </div>
                        <div className="w-full flex flex-col overflow-y-auto">
                            {menuNavigation.map((item, index) => (
                                item.details.some(detail => detail.permissions === true) && (

                                    <div key={index}>
                                        <div className="text-slate-500 text-xs py-3 px-4 font-bold uppercase">
                                            {item.title}
                                        </div>
                                        {item.details.map((detail, indexDetail) => (
                                            detail.hasOwnProperty('subdetails') ?
                                                <LinkItemDropdown
                                                    key={indexDetail}
                                                    title={detail.title}
                                                    icon={detail.icon}
                                                    data={detail.subdetails}
                                                    access={detail.permissions}
                                                    sidebarOpen={true}
                                                    onClick={() => setIsToggle(!isToggle)}
                                                />
                                                :
                                                <LinkItem
                                                    key={indexDetail}
                                                    title={detail.title}
                                                    icon={detail.icon}
                                                    href={detail.href}
                                                    access={detail.permissions}
                                                    sidebarOpen={true}
                                                    onClick={() => setIsToggle(!isToggle)}
                                                />
                                        ))}
                                    </div>
                                )
                            ))}
                        </div>
                    </div>
                </div>
            }
        </>
    )
}
