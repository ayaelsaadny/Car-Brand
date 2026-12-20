using System;
using System.ComponentModel.DataAnnotations;
using System.Linq;
using System.Text.RegularExpressions;

namespace Limousine.Application.Validation
{
    /// <summary>
    /// Validates any international phone number (7 to 15 digits, optional +, spaces, dashes, dots, parentheses).
    /// Examples: +1 647 952 5412, +201275657569, +44 20 7946 0958, (647) 952-5412
    /// </summary>
    [AttributeUsage(AttributeTargets.Property | AttributeTargets.Field, AllowMultiple = false)]
    public class NorthAmericanPhoneAttribute : ValidationAttribute
    {
        public const string DefaultMessage = "Please enter a valid phone number with country code (e.g. +1 647 952 5412).";

        // Any international number: optional +, then digits and common separators
        public const string Pattern = @"^\+?[\d\s\-().]{7,25}$";
        public static readonly Regex PhoneRegex = new(Pattern, RegexOptions.Compiled);

        // Old US/Canada pattern, kept only to decide when to apply North American formatting
        public const string NorthAmericanPattern = @"^(\+?1\s*[-.]?\s*)?\(?[2-9][0-9]{2}\)?\s*[-.]?\s*[0-9]{3}\s*[-.]?\s*[0-9]{4}$";
        public static readonly Regex NorthAmericanRegex = new(NorthAmericanPattern, RegexOptions.Compiled);

        public NorthAmericanPhoneAttribute() : base(DefaultMessage) { }

        public static bool IsValidPhone(string? phone)
        {
            if (string.IsNullOrWhiteSpace(phone))
                return false;

            var trimmed = phone.Trim();
            if (!PhoneRegex.IsMatch(trimmed))
                return false;

            var digitCount = trimmed.Count(char.IsDigit);
            return digitCount >= 7 && digitCount <= 15;
        }

        public static bool IsNorthAmericanPhone(string? phone)
        {
            return !string.IsNullOrWhiteSpace(phone) && NorthAmericanRegex.IsMatch(phone.Trim());
        }

        protected override ValidationResult? IsValid(object? value, ValidationContext validationContext)
        {
            if (value == null)
                return ValidationResult.Success;

            var str = value.ToString();
            if (string.IsNullOrWhiteSpace(str))
                return ValidationResult.Success;

            return IsValidPhone(str)
                ? ValidationResult.Success
                : new ValidationResult(ErrorMessage ?? DefaultMessage);
        }
    }
}