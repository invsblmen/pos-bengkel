import { Fragment } from 'react';
import { Dialog, Transition } from '@headlessui/react';

export default function Modal({
    children,
    title,
    show = false,
    maxWidth = '2xl',
    closeable = true,
    scrollable = true,
    panelClassName,
    headerAction,
    onClose = () => { },
}) {
    const close = () => {
        if (closeable) {
            onClose();
        }
    };

    const maxWidthClass = {
        sm: 'sm:max-w-sm',
        md: 'sm:max-w-md',
        lg: 'sm:max-w-lg',
        xl: 'sm:max-w-xl',
        '2xl': 'sm:max-w-2xl',
        '3xl': 'sm:max-w-3xl',
        '4xl': 'sm:max-w-4xl',
        '5xl': 'sm:max-w-5xl',
    }[maxWidth];

    return (
        <Transition show={show} as={Fragment} leave="duration-150">
            <Dialog
                as="div"
                id="modal"
                className="fixed inset-0 flex items-start sm:items-center overflow-hidden px-4 py-10 sm:px-6 sm:py-12 z-50 transition-[opacity,transform] print:hidden"
                onClose={close}
            >
                <Transition.Child
                    as={Fragment}
                    enter="motion-modal-enter"
                    enterFrom="opacity-0"
                    enterTo="opacity-100"
                    leave="motion-modal-leave"
                    leaveFrom="opacity-100"
                    leaveTo="opacity-0"
                >
                    <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[4px]" />
                </Transition.Child>

                <Transition.Child
                    as={Fragment}
                    enter="motion-modal-enter"
                    enterFrom="opacity-0 translate-y-2 sm:translate-y-0 sm:scale-[0.96]"
                    enterTo="opacity-100 translate-y-0 sm:scale-100"
                    leave="motion-modal-leave"
                    leaveFrom="opacity-100 translate-y-0 sm:scale-100"
                    leaveTo="opacity-0 translate-y-2 sm:translate-y-0 sm:scale-[0.96]"
                >
                    <Dialog.Panel
                        className={`relative mb-10 max-h-[calc(100vh-5rem)] w-full sm:mx-auto transition-[opacity,transform] ${maxWidthClass} ${panelClassName ?? 'velora-layered overflow-hidden border border-primary-200/60 bg-white dark:border-primary-800/50 dark:bg-slate-900 rounded-xl'}`}
                    >
                        {title ? (
                            <div className={'flex items-center gap-2 border-b border-primary-100 bg-linear-to-r from-primary-50/70 to-accent-50/50 px-5 dark:border-slate-800 dark:from-primary-950/40 dark:to-accent-950/25 ' + (headerAction ? 'py-2.5' : 'py-4')}>
                                <Dialog.Title className="min-w-0 flex-1 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                                    {title}
                                </Dialog.Title>
                                {headerAction}
                            </div>
                        ) : null}
                        <div className={scrollable ? 'max-h-[calc(100vh-9rem)] overflow-y-auto p-4 sm:p-6' : ''}>
                            {children}
                        </div>
                    </Dialog.Panel>
                </Transition.Child>
            </Dialog>
        </Transition>
    );
}
