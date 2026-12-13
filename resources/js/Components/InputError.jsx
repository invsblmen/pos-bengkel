export default function InputError({ message, className = '', ...props }) {
    return message ? (
        <p {...props} role="alert" className={'text-sm text-danger-600 dark:text-danger-400 ' + className}>
            {message}
        </p>
    ) : null;
}
