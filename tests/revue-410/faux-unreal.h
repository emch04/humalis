// Faux en-têtes minimaux d'Unreal Engine 5 pour compiler et exécuter le code C++ du moteur Humalis
// (HumalisJeu, HumalisInterface, HumalisModeDeJeu, HumalisSauvegarde, HumalisVehicule) sans Unreal Editor,
// sous AddressSanitizer et UndefinedBehaviorSanitizer.
#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <functional>
#include <initializer_list>
#include <map>
#include <memory>
#include <set>
#include <sstream>
#include <string>
#include <tuple>
#include <type_traits>
#include <unordered_set>
#include <utility>
#include <vector>

using int32 = std::int32_t;
using int64 = std::int64_t;
using uint8 = std::uint8_t;
using uint32 = std::uint32_t;
using TCHAR = char;

#ifndef TEXT
#define TEXT(x) x
#endif
#ifndef UTF8_TO_TCHAR
#define UTF8_TO_TCHAR(x) (x)
#endif
#ifndef TCHAR_TO_UTF8
#define TCHAR_TO_UTF8(x) (x)
#endif
#ifndef UE_BUILD_SHIPPING
#define UE_BUILD_SHIPPING 0
#endif

#define UCLASS(...)
#define USTRUCT(...)
#define UPROPERTY(...)
#define UFUNCTION(...)
#define GENERATED_BODY()
#define INDEX_NONE (-1)
#define ECVF_SetByCode 0

constexpr double UE_PI = 3.14159265358979323846;
constexpr double UE_DOUBLE_PI = 3.14159265358979323846;

#define DEFINE_LOG_CATEGORY_STATIC(Nom, Defaut, Compile) static int Nom = 0;
#define UE_LOG(Cat, Verb, Fmt, ...) do { (void)(Cat); HumalisFaux::Journal(#Verb, FString::Printf(Fmt, ##__VA_ARGS__)); } while (0)

namespace ESearchCase {
enum Type { CaseSensitive, IgnoreCase };
}

class FString {
public:
	std::string S;
	FString() = default;
	FString(const char* P) : S(P ? P : "") {}
	FString(std::string Str) : S(std::move(Str)) {}
	const char* operator*() const { return S.c_str(); }
	bool IsEmpty() const { return S.empty(); }
	int32 Len() const { return static_cast<int32>(S.size()); }
	bool operator==(const FString& O) const { return S == O.S; }
	bool operator!=(const FString& O) const { return S != O.S; }
	bool operator<(const FString& O) const { return S < O.S; }
	FString operator+(const FString& O) const { return FString(S + O.S); }
	FString operator+(const char* O) const { return FString(S + (O ? O : "")); }
	FString& operator+=(const FString& O) { S += O.S; return *this; }
	FString& operator+=(const char* O) { if (O) S += O; return *this; }
	void AppendChar(TCHAR C) { S.push_back(C); }

	bool StartsWith(const FString& P, ESearchCase::Type Casse = ESearchCase::IgnoreCase) const {
		if (P.S.size() > S.size()) return false;
		if (Casse == ESearchCase::CaseSensitive) return S.compare(0, P.S.size(), P.S) == 0;
		for (size_t i = 0; i < P.S.size(); ++i) {
			if (std::tolower(static_cast<unsigned char>(S[i])) != std::tolower(static_cast<unsigned char>(P.S[i]))) return false;
		}
		return true;
	}
	bool EndsWith(const FString& P) const {
		return P.S.size() <= S.size() && S.compare(S.size() - P.S.size(), P.S.size(), P.S) == 0;
	}
	FString Mid(int32 Debut) const {
		if (Debut < 0) Debut = 0;
		return size_t(Debut) >= S.size() ? FString() : FString(S.substr(size_t(Debut)));
	}
	void RemoveFromEnd(const FString& Fin) {
		if (EndsWith(Fin)) S.resize(S.size() - Fin.S.size());
	}
	bool Contains(const FString& Sous, ESearchCase::Type Casse = ESearchCase::IgnoreCase) const {
		if (Casse == ESearchCase::CaseSensitive) return S.find(Sous.S) != std::string::npos;
		std::string A = S, B = Sous.S;
		for (char& c : A) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
		for (char& c : B) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
		return A.find(B) != std::string::npos;
	}
	FString Replace(const char* Cherche, const char* Par) const {
		std::string R = S;
		std::string C(Cherche ? Cherche : ""), P(Par ? Par : "");
		if (C.empty()) return FString(R);
		size_t pos = 0;
		while ((pos = R.find(C, pos)) != std::string::npos) {
			R.replace(pos, C.size(), P);
			pos += P.size();
		}
		return FString(R);
	}
	FString ReplaceCharWithEscapedChar() const {
		std::string R;
		for (char c : S) {
			if (c == '\\') R += "\\\\";
			else if (c == '"') R += "\\\"";
			else if (c == '\n') R += "\\n";
			else R += c;
		}
		return FString(R);
	}
	static FString Chr(TCHAR C) { return FString(std::string(1, C)); }
	static FString Printf(const char* Fmt, ...) {
		va_list Ap;
		va_start(Ap, Fmt);
		va_list Ap2;
		va_copy(Ap2, Ap);
		int N = std::vsnprintf(nullptr, 0, Fmt, Ap);
		va_end(Ap);
		if (N < 0) { va_end(Ap2); return FString(); }
		std::string R(size_t(N) + 1, '\0');
		std::vsnprintf(R.data(), R.size(), Fmt, Ap2);
		va_end(Ap2);
		R.resize(size_t(N));
		return FString(std::move(R));
	}
};

inline FString operator+(const char* A, const FString& B) { return FString(std::string(A ? A : "") + B.S); }

struct FChar {
	static bool IsAlnum(TCHAR C) { return std::isalnum(static_cast<unsigned char>(C)) != 0; }
	static TCHAR ToUpper(TCHAR C) { return static_cast<TCHAR>(std::toupper(static_cast<unsigned char>(C))); }
};

class FName {
public:
	std::string S;
	FName() = default;
	FName(const char* P) : S(P ? P : "") {}
	FString ToString() const { return FString(S); }
	bool operator==(const FName& O) const { return S == O.S; }
};
static const FName NAME_None;

class FText {
public:
	FString S;
	FText() = default;
	explicit FText(FString Str) : S(std::move(Str)) {}
	static FText FromString(const FString& Str) { return FText(Str); }
	FString ToString() const { return S; }
};

template <typename K, typename V>
struct TPair {
	K Key;
	V Value;
	TPair() = default;
	TPair(K k, V v) : Key(std::move(k)), Value(std::move(v)) {}
};

template <typename T>
class TArray {
public:
	std::vector<T> V;
	TArray() = default;
	TArray(std::initializer_list<T> L) : V(L) {}
	int32 Num() const { return static_cast<int32>(V.size()); }
	bool IsValidIndex(int32 i) const { return i >= 0 && i < Num(); }
	T& operator[](int32 i) { return V[size_t(i)]; }
	const T& operator[](int32 i) const { return V[size_t(i)]; }
	void Add(const T& X) { V.push_back(X); }
	void Add(T&& X) { V.push_back(std::move(X)); }
	template <typename... Args>
	void Emplace(Args&&... args) { V.emplace_back(std::forward<Args>(args)...); }
	void Reset() { V.clear(); }
	void Remove(const T& X) { V.erase(std::remove(V.begin(), V.end(), X), V.end()); }
	void RemoveAt(int32 i) { if (IsValidIndex(i)) V.erase(V.begin() + i); }
	template <typename Pred>
	void RemoveAll(Pred P) { V.erase(std::remove_if(V.begin(), V.end(), P), V.end()); }
	template <typename Pred>
	void Sort(Pred P) {
		if constexpr (std::is_pointer_v<T>) {
			std::sort(V.begin(), V.end(), [&](const T& A, const T& B) { return P(*A, *B); });
		} else {
			std::sort(V.begin(), V.end(), P);
		}
	}
	auto begin() { return V.begin(); }
	auto end() { return V.end(); }
	auto begin() const { return V.begin(); }
	auto end() const { return V.end(); }
};

template <typename K, typename V>
class TMap {
public:
	std::vector<TPair<K, V>> Paires;
	V& operator[](const K& k) { return FindOrAdd(k); }
	V* Find(const K& k) {
		for (auto& P : Paires) if (P.Key == k) return &P.Value;
		return nullptr;
	}
	const V* Find(const K& k) const {
		for (const auto& P : Paires) if (P.Key == k) return &P.Value;
		return nullptr;
	}
	V& Add(const K& k, const V& v = V()) {
		if (V* E = Find(k)) { *E = v; return *E; }
		Paires.emplace_back(k, v);
		return Paires.back().Value;
	}
	V& FindOrAdd(const K& k) {
		if (V* E = Find(k)) return *E;
		Paires.emplace_back(k, V());
		return Paires.back().Value;
	}
	void Remove(const K& k) {
		Paires.erase(std::remove_if(Paires.begin(), Paires.end(), [&](const auto& P) { return P.Key == k; }), Paires.end());
	}
	auto begin() { return Paires.begin(); }
	auto end() { return Paires.end(); }
	auto begin() const { return Paires.begin(); }
	auto end() const { return Paires.end(); }
};

template <typename T>
class TSet {
public:
	std::set<T> S;
	void Add(const T& X) { S.insert(X); }
	bool Contains(const T& X) const { return S.count(X) > 0; }
	void Reset() { S.clear(); }
};

template <typename T>
class TSharedPtr {
public:
	std::shared_ptr<T> P;
	TSharedPtr() = default;
	TSharedPtr(std::nullptr_t) {}
	TSharedPtr(std::shared_ptr<T> Ptr) : P(std::move(Ptr)) {}
	template <typename U, typename = std::enable_if_t<std::is_convertible_v<U*, T*>>>
	TSharedPtr(const TSharedPtr<U>& O) : P(O.P) {}
	bool IsValid() const { return static_cast<bool>(P); }
	void Reset() { P.reset(); }
	T* Get() const { return P.get(); }
	T* operator->() const { return P.get(); }
	T& operator*() const { return *P; }
	explicit operator bool() const { return static_cast<bool>(P); }
	bool operator==(const TSharedPtr& O) const { return P == O.P; }
};
template <typename T>
using TUniquePtr = std::unique_ptr<T>;
template <typename T, typename... Args>
TSharedPtr<T> MakeShared(Args&&... args) { return TSharedPtr<T>(std::make_shared<T>(std::forward<Args>(args)...)); }
template <typename T>
auto MoveTemp(T&& X) { return std::move(X); }

template <typename T>
class TObjectPtr {
public:
	T* P = nullptr;
	TObjectPtr() = default;
	TObjectPtr(std::nullptr_t) : P(nullptr) {}
	TObjectPtr(T* Ptr) : P(Ptr) {}
	template <typename U, typename = std::enable_if_t<std::is_convertible_v<U*, T*>>>
	TObjectPtr(const TObjectPtr<U>& O) : P(O.P) {}
	T* Get() const { return P; }
	T* operator->() const { return P; }
	T& operator*() const { return *P; }
	operator T*() const { return P; }
	explicit operator bool() const { return P != nullptr; }
};

struct FMath {
	template <typename T>
	static T Clamp(T X, T Min, T Max) { return X < Min ? Min : (X > Max ? Max : X); }
};

struct FVector2D {
	double X = 0, Y = 0;
	FVector2D() = default;
	FVector2D(double x, double y) : X(x), Y(y) {}
	static const FVector2D ZeroVector;
};
inline const FVector2D FVector2D::ZeroVector{0, 0};

struct FRotator {
	double Pitch = 0, Yaw = 0, Roll = 0;
	FRotator() = default;
	FRotator(double p, double y, double r) : Pitch(p), Yaw(y), Roll(r) {}
	static const FRotator ZeroRotator;
};
inline const FRotator FRotator::ZeroRotator{0, 0, 0};

struct FVector {
	double X = 0, Y = 0, Z = 0;
	FVector() = default;
	FVector(double v) : X(v), Y(v), Z(v) {}
	FVector(double x, double y, double z) : X(x), Y(y), Z(z) {}
	static const FVector ZeroVector;
	static const FVector UpVector;
	FVector operator+(const FVector& O) const { return {X + O.X, Y + O.Y, Z + O.Z}; }
	FVector operator-(const FVector& O) const { return {X - O.X, Y - O.Y, Z - O.Z}; }
	FVector operator*(double s) const { return {X * s, Y * s, Z * s}; }
	FRotator Rotation() const {
		double l = std::hypot(X, Y, Z);
		if (l < 1e-9) return FRotator::ZeroRotator;
		return FRotator(std::asin(FMath::Clamp(Z / l, -1.0, 1.0)) * 180.0 / UE_PI, std::atan2(Y, X) * 180.0 / UE_PI, 0.0);
	}
	static double Dist(const FVector& A, const FVector& B) { return std::hypot(A.X - B.X, A.Y - B.Y, A.Z - B.Z); }
};
inline const FVector FVector::ZeroVector{0, 0, 0};
inline const FVector FVector::UpVector{0, 0, 1};

struct FMatrix {
	FVector C0, C1, C2, O;
	FMatrix(const FVector& x, const FVector& y, const FVector& z, const FVector& o) : C0(x), C1(y), C2(z), O(o) {}
};

struct FQuat {
	double X = 0, Y = 0, Z = 0, W = 1;
	FQuat() = default;
	FQuat(double x, double y, double z, double w) : X(x), Y(y), Z(z), W(w) {}
	FQuat(const FVector& Axis, double AngleRad) {
		double s = std::sin(AngleRad * 0.5);
		X = Axis.X * s; Y = Axis.Y * s; Z = Axis.Z * s; W = std::cos(AngleRad * 0.5);
	}
	explicit FQuat(const FMatrix&) : X(0), Y(0), Z(0), W(1) {}
	static const FQuat Identity;
	void Normalize() {
		double n = std::sqrt(X*X + Y*Y + Z*Z + W*W);
		if (n > 1e-12) { X /= n; Y /= n; Z /= n; W /= n; }
	}
	FQuat Inverse() const { return {-X, -Y, -Z, W}; }
	FQuat operator*(const FQuat& B) const {
		return {
			W*B.X + X*B.W + Y*B.Z - Z*B.Y,
			W*B.Y - X*B.Z + Y*B.W + Z*B.X,
			W*B.Z + X*B.Y - Y*B.X + Z*B.W,
			W*B.W - X*B.X - Y*B.Y - Z*B.Z
		};
	}
	FVector GetAxisX() const { return {1 - 2*(Y*Y + Z*Z), 2*(X*Y + Z*W), 2*(X*Z - Y*W)}; }
	FVector GetAxisY() const { return {2*(X*Y - Z*W), 1 - 2*(X*X + Z*Z), 2*(Y*Z + X*W)}; }
	FVector GetAxisZ() const { return {2*(X*Z + Y*W), 2*(Y*Z - X*W), 1 - 2*(X*X + Y*Y)}; }
};
inline const FQuat FQuat::Identity{0, 0, 0, 1};

struct FTransform {
	FQuat Rotation = FQuat::Identity;
	FVector Translation = FVector::ZeroVector;
	FTransform() = default;
	FTransform(const FQuat& R, const FVector& T) : Rotation(R), Translation(T) {}
	static const FTransform Identity;
	FVector GetLocation() const { return Translation; }
};
inline const FTransform FTransform::Identity{};

struct FColor {
	uint8 R = 0, G = 0, B = 0, A = 255;
	static const FColor Red;
	static FColor FromHex(const FString& Hex) {
		FColor C;
		if (Hex.S.size() == 7 && Hex.S[0] == '#') {
			unsigned long V = std::strtoul(Hex.S.c_str() + 1, nullptr, 16);
			C.R = uint8((V >> 16) & 255); C.G = uint8((V >> 8) & 255); C.B = uint8(V & 255);
		}
		return C;
	}
};
inline const FColor FColor::Red{255, 0, 0, 255};

struct FLinearColor {
	float R = 0, G = 0, B = 0, A = 1;
	FLinearColor() = default;
	FLinearColor(float r, float g, float b, float a = 1.0f) : R(r), G(g), B(b), A(a) {}
	explicit FLinearColor(const FColor& C) : R(C.R / 255.0f), G(C.G / 255.0f), B(C.B / 255.0f), A(C.A / 255.0f) {}
};

class UClass;
class UWorld;

class UObject {
public:
	static inline std::unordered_set<const UObject*> Vivants;
	static inline std::vector<std::unique_ptr<UObject>> Alloues;
	UObject() { Vivants.insert(this); }
	virtual ~UObject() { Vivants.erase(this); }
	FString NomObj;
	FString GetName() const { return NomObj.IsEmpty() ? FString("UObject") : NomObj; }
	static UClass* StaticClass();
	virtual UClass* GetClass() const;
	virtual const char* TypeId() const { return "UObject"; }
	template <typename T>
	T* GetDefaultObject() const { static T Defaut; return &Defaut; }
};

struct FTopLevelAssetPath { bool operator==(const FTopLevelAssetPath&) const { return true; } };
class UClass : public UObject {
public:
	std::string NomClasse;
	static UClass* StaticClass() { static UClass C; return &C; }
	FString GetName() const { return FString(NomClasse.empty() ? "UClass" : NomClasse); }
	FTopLevelAssetPath GetClassPathName() const { return {}; }
	struct FProperty* FindPropertyByName(FName) { return nullptr; }
};
inline UClass* UObject::StaticClass() { return UClass::StaticClass(); }
inline UClass* UObject::GetClass() const { return UClass::StaticClass(); }

template <typename T>
class TWeakObjectPtr {
public:
	T* P = nullptr;
	TWeakObjectPtr() = default;
	TWeakObjectPtr(std::nullptr_t) : P(nullptr) {}
	TWeakObjectPtr(T* Ptr) : P(Ptr) {}
	template <typename U, typename = std::enable_if_t<std::is_convertible_v<U*, T*>>>
	TWeakObjectPtr(const TWeakObjectPtr<U>& O) : P(O.P) {}
	template <typename U, typename = std::enable_if_t<std::is_convertible_v<U*, T*>>>
	TWeakObjectPtr(const TObjectPtr<U>& O) : P(O.Get()) {}
	bool IsValid() const { return P != nullptr && UObject::Vivants.count(static_cast<const UObject*>(P)) > 0; }
	T* Get() const { return IsValid() ? P : nullptr; }
	T* operator->() const { return Get(); }
	void Reset() { P = nullptr; }
};

template <typename T, typename U>
T* Cast(U* Ptr) { return dynamic_cast<T*>(Ptr); }

template <typename T, typename U>
T* Cast(const TObjectPtr<U>& Ptr) { return dynamic_cast<T*>(Ptr.Get()); }

template <typename T, typename U>
T* CastField(U* Ptr) { return dynamic_cast<T*>(Ptr); }

template <typename T>
T* NewObject(UObject* = nullptr, FName = NAME_None) {
	auto P = std::make_unique<T>();
	T* Raw = P.get();
	UObject::Alloues.push_back(std::move(P));
	return Raw;
}

template <typename T>
T* LoadObject(UObject*, const char*) { return nullptr; }

struct FProperty { virtual ~FProperty() = default; template <typename T> T* ContainerPtrToValuePtr(void* A) { return static_cast<T*>(A); } };
struct FDoubleProperty : FProperty { void SetPropertyValue(void*, double) {} };
struct FFloatProperty : FProperty { void SetPropertyValue(void*, float) {} };
struct FIntProperty : FProperty { void SetPropertyValue(void*, int32) {} };
struct FBoolProperty : FProperty { void SetPropertyValue(void*, bool) {} };
struct FStrProperty : FProperty { void SetPropertyValue(void*, const FString&) {} };

namespace EEndPlayReason { enum Type { Destroyed, LevelTransition, Quit }; }
enum class ETeleportType { None, TeleportPhysics };
enum class ESpawnActorCollisionHandlingMethod { Undefined, AlwaysSpawn };
namespace ECollisionEnabled { enum Type { NoCollision, QueryOnly, PhysicsOnly, QueryAndPhysics }; }
namespace EComponentMobility { enum Type { Static, Stationary, Movable }; }
enum ECollisionChannel { ECC_WorldStatic, ECC_WorldDynamic, ECC_PhysicsBody, ECC_Pawn, ECC_Vehicle };
enum EMovementMode { MOVE_None, MOVE_Walking, MOVE_Falling };
enum EHorizontalAlignment { HAlign_Fill, HAlign_Left, HAlign_Center, HAlign_Right };
struct FMargin { float Left = 0, Top = 0, Right = 0, Bottom = 0; FMargin(float a = 0, float b = 0) : Left(a), Top(b), Right(a), Bottom(b) {} };
struct FAnchors { float MinX = 0, MinY = 0, MaxX = 0, MaxY = 0; FAnchors(float x = 0, float y = 0) : MinX(x), MinY(y), MaxX(x), MaxY(y) {} };
struct FSlateFontInfo {};
struct FCoreStyle { static FSlateFontInfo GetDefaultFontStyle(const char*, int32) { return {}; } };

struct FActorSpawnParameters { ESpawnActorCollisionHandlingMethod SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::Undefined; };
struct FTickGroup { int Dummy = 0; };
constexpr int TG_PrePhysics = 0;

struct FPrimaryActorTickFunction { bool bCanEverTick = false; int TickGroup = 0; };

class USceneComponent : public UObject {
public:
	void SetupAttachment(USceneComponent*) {}
	void SetRelativeScale3D(const FVector&) {}
	void SetRelativeLocation(const FVector&) {}
	void SetRelativeRotation(const FQuat&) {}
	void SetWorldScale3D(const FVector&) {}
	void SetWorldLocation(const FVector&) {}
	void RegisterComponent() {}
	void SetMobility(EComponentMobility::Type) {}
	FVector GetComponentLocation() const { return FVector::ZeroVector; }
	FQuat GetComponentQuat() const { return FQuat::Identity; }
};

struct FCollisionShape {};
class UPhysicalMaterial : public UObject {
public:
	float Friction = 0.5f, StaticFriction = 0.5f, Restitution = 0.0f;
	bool bOverrideRestitutionCombineMode = false;
	int RestitutionCombineMode = 0;
};
namespace EFrictionCombineMode { constexpr int Max = 1; }

class UPrimitiveComponent : public USceneComponent {
public:
	void SetCollisionEnabled(ECollisionEnabled::Type) {}
	void SetCollisionProfileName(const char*) {}
	void SetCollisionObjectType(ECollisionChannel) {}
	void SetPhysMaterialOverride(UPhysicalMaterial*) {}
	void SetSimulatePhysics(bool) {}
	void SetMassOverrideInKg(FName, float, bool) {}
	void SetLinearDamping(float) {}
	void SetAngularDamping(float) {}
	void SetEnableGravity(bool) {}
	void WakeAllRigidBodies() {}
	void AddLocalOffset(const FVector&) {}
	void SetPhysicsLinearVelocity(const FVector&, bool) {}
	void AddForce(const FVector&, FName, bool) {}
	FVector GetPhysicsLinearVelocity() const { return FVector::ZeroVector; }
	FCollisionShape GetCollisionShape(float = 0.0f) const { return {}; }
	void RecreatePhysicsState() {}
};

class UBoxComponent : public UPrimitiveComponent {
public:
	void SetBoxExtent(const FVector&) {}
	void SetCenterOfMass(const FVector&) {}
};
class USphereComponent : public UPrimitiveComponent { public: void SetSphereRadius(float) {} };
class UCapsuleComponent : public UPrimitiveComponent { public: void SetCapsuleSize(float, float) {} };

class UStaticMesh : public UObject { public: FString GetPathName() const { return ""; } };
class USkeletalMesh : public UObject { public: UObject* GetSkeleton() const { return nullptr; } };
class UAnimSequence : public UObject { public: UObject* GetSkeleton() const { return nullptr; } };
class UMaterialInterface : public UObject {};
class UMaterialInstanceDynamic : public UMaterialInterface {
public:
	static UMaterialInstanceDynamic* Create(UMaterialInterface*, UObject*) { return NewObject<UMaterialInstanceDynamic>(); }
	void SetVectorParameterValue(const char*, const FLinearColor&) {}
};
class UStaticMeshComponent : public UPrimitiveComponent {
public:
	void SetStaticMesh(UStaticMesh*) {}
	UStaticMesh* GetStaticMesh() const { return nullptr; }
	void SetMaterial(int32, UMaterialInterface*) {}
	UMaterialInterface* GetMaterial(int32) const { return nullptr; }
	void SetCastShadow(bool) {}
};
class USkeletalMeshComponent : public UPrimitiveComponent {
public:
	TArray<FName> ComponentTags;
	void SetSkeletalMesh(USkeletalMesh*) {}
	USkeletalMesh* GetSkeletalMeshAsset() const { return nullptr; }
	bool ComponentHasTag(FName) const { return false; }
	bool IsPlaying() const { return false; }
	void Stop() {}
	void PlayAnimation(UAnimSequence*, bool) {}
	void SetPlayRate(float) {}
};

class UAudioComponent : public USceneComponent {
public:
	void Play() {}
	void Stop() {}
	void SetVolumeMultiplier(float) {}
};

class USoundBase : public UObject {};
class USoundWave : public USoundBase { public: bool bLooping = false; };
namespace EAttenuationShape { enum Type { Sphere }; }
struct FSoundAttenuationSettings {
	bool bAttenuate = false, bSpatialize = false, bEnableOcclusion = false;
	EAttenuationShape::Type AttenuationShape = EAttenuationShape::Sphere;
	FVector AttenuationShapeExtents;
	float FalloffDistance = 0, OcclusionLowPassFilterFrequency = 0, OcclusionVolumeAttenuation = 0;
	ECollisionChannel OcclusionTraceChannel = ECC_WorldStatic;
};
class USoundAttenuation : public UObject { public: FSoundAttenuationSettings Attenuation; };

class AActor : public UObject {
public:
	using Super = AActor;
	FPrimaryActorTickFunction PrimaryActorTick;
	USceneComponent* Racine = nullptr;
	USceneComponent* RootComponent = nullptr;
	FTransform Transform;
	UWorld* Monde = nullptr;
	TArray<UObject*> Composants;
	bool bHidden = false;
	static UClass* StaticClass() { static UClass C; return &C; }
	template <typename T> T* CreateDefaultSubobject(const char*) { return NewObject<T>(); }
	UWorld* GetWorld() const { return Monde; }
	USceneComponent* GetRootComponent() const { return RootComponent ? RootComponent : Racine; }
	void SetRootComponent(USceneComponent* C) { Racine = RootComponent = C; }
	void SetActorLocation(const FVector& L, bool = false, void* = nullptr, ETeleportType = ETeleportType::None) { Transform.Translation = L; }
	void SetActorRotation(const FRotator&) {}
	void SetActorTransform(const FTransform& T, bool = false, void* = nullptr, ETeleportType = ETeleportType::None) { Transform = T; }
	void SetActorLocationAndRotation(const FVector& L, const FQuat& Q, bool = false, void* = nullptr, ETeleportType = ETeleportType::None) { Transform.Translation = L; Transform.Rotation = Q; }
	void SetActorLocationAndRotation(const FVector& L, const FRotator&) { Transform.Translation = L; }
	void SetActorScale3D(const FVector&) {}
	void FinishSpawning(const FTransform&) {}
	FVector GetActorLocation() const { return Transform.Translation; }
	FQuat GetActorQuat() const { return Transform.Rotation; }
	void SetActorEnableCollision(bool) {}
	void SetActorHiddenInGame(bool H) { bHidden = H; }
	void EnableInput(class APlayerController*) {}
	void Destroy() { delete this; }
	template <typename T> void GetComponents(TArray<T*>& Out) const { (void)Out; }
	virtual void BeginPlay() {}
	virtual void EndPlay(const EEndPlayReason::Type) {}
	virtual void Tick(float) {}
};

class APawn : public AActor {};
class UCharacterMovementComponent : public UObject {
public:
	FVector Velocity = FVector::ZeroVector;
	float MaxStepHeight = 0, MaxWalkSpeed = 0, MaxAcceleration = 0, BrakingDecelerationWalking = 0, GroundFriction = 0, AirControl = 0;
	bool bRunPhysicsWithNoController = false;
	void SetWalkableFloorAngle(float) {}
	void SetMovementMode(EMovementMode) {}
	bool IsMovingOnGround() const { return true; }
};
class ACharacter : public APawn {
public:
	UCapsuleComponent* Capsule = NewObject<UCapsuleComponent>();
	UCharacterMovementComponent* Mouvement = NewObject<UCharacterMovementComponent>();
	static UClass* StaticClass() { static UClass C; return &C; }
	UCapsuleComponent* GetCapsuleComponent() const { return Capsule; }
	UCharacterMovementComponent* GetCharacterMovement() const { return Mouvement; }
};

class ULightComponent : public USceneComponent {
public:
	void SetIntensity(float) {}
	void SetLightColor(const FLinearColor&) {}
};
class UPointLightComponent : public ULightComponent { public: void SetAttenuationRadius(float) {} };
class UExponentialHeightFogComponent : public USceneComponent {
public:
	void SetStartDistance(float) {}
	void SetFogDensity(float) {}
	void SetFogInscatteringColor(const FLinearColor&) {}
	void SetVolumetricFog(bool) {}
};
class ADirectionalLight : public AActor { public: ULightComponent* L = NewObject<ULightComponent>(); ULightComponent* GetLightComponent() const { return L; } };
class APointLight : public AActor { public: UPointLightComponent* L = NewObject<UPointLightComponent>(); UPointLightComponent* GetLightComponent() const { return L; } };
class AExponentialHeightFog : public AActor { public: UExponentialHeightFogComponent* C = NewObject<UExponentialHeightFogComponent>(); UExponentialHeightFogComponent* GetComponent() const { return C; } };
class AVolumetricCloud : public AActor {};
class AStaticMeshActor : public AActor { public: UStaticMeshComponent* M = NewObject<UStaticMeshComponent>(); UStaticMeshComponent* GetStaticMeshComponent() const { return M; } };

class UCineCameraComponent : public USceneComponent {
public:
	void SetCurrentFocalLength(float) {}
	void SetCurrentAperture(float) {}
};
class ACineCameraActor : public AActor {
public:
	UCineCameraComponent* C = NewObject<UCineCameraComponent>();
	UCineCameraComponent* GetCineCameraComponent() const { return C; }
};

class AGameModeBase : public AActor {
public:
	using Super = AGameModeBase;
	UClass* DefaultPawnClass = nullptr;
	virtual void StartPlay() {}
};

class AWorldSettings : public UObject {
public:
	bool bGlobalGravitySet = false, bWorldGravitySet = false;
	float GlobalGravityZ = -980.0f, WorldGravityZ = -980.0f;
};

struct FHitResult {
	float Time = 1.0f;
	FVector ImpactPoint = FVector::ZeroVector;
	UPrimitiveComponent* GetComponent() const { return nullptr; }
};
struct FOverlapResult { AActor* GetActor() const { return nullptr; } };
struct FCollisionQueryParams {
	FCollisionQueryParams(const char* = nullptr, bool = false, const AActor* = nullptr) {}
	void AddIgnoredActor(const AActor*) {}
};
struct FCollisionObjectQueryParams {
	static constexpr int AllObjects = 0;
	FCollisionObjectQueryParams(int = 0) {}
	void AddObjectTypesToQuery(ECollisionChannel) {}
};

struct FKey { int Code = 0; };
namespace EKeys {
inline const FKey Left{1}, Right{2}, Up{3}, Down{4}, SpaceBar{5}, Escape{6}, Tab{7}, Delete{8}, BackSpace{9}, Home{10}, End{11};
inline const FKey LeftShift{12}, RightShift{13}, LeftAlt{14}, RightAlt{15}, LeftControl{16}, RightControl{17}, LeftCommand{18}, RightCommand{19};
inline const FKey Enter{20}, Add{21}, Equals{22}, Subtract{23}, Hyphen{24};
inline const FKey A{30}, B{31}, C{32}, D{33}, E{34}, F{35}, G{36}, H{37}, I{38}, J{39}, K{40}, L{41}, M{42}, N{43}, O{44}, P{45}, Q{46}, R{47}, S{48}, T{49}, U{50}, V{51}, W{52}, X{53}, Y{54}, Z{55};
inline const FKey Zero{60}, One{61}, Two{62}, Three{63}, Four{64}, Five{65}, Six{66}, Seven{67}, Eight{68}, Nine{69};
inline const FKey NumPadZero{70}, NumPadOne{71}, NumPadTwo{72}, NumPadThree{73}, NumPadFour{74}, NumPadFive{75}, NumPadSix{76}, NumPadSeven{77}, NumPadEight{78}, NumPadNine{79};
inline const FKey Gamepad_FaceButton_Bottom{80}, Gamepad_FaceButton_Right{81}, Gamepad_FaceButton_Left{82}, Gamepad_FaceButton_Top{83};
inline const FKey Gamepad_LeftShoulder{84}, Gamepad_RightShoulder{85}, Gamepad_Special_Right{86};
inline const FKey Gamepad_DPad_Up{87}, Gamepad_DPad_Down{88}, Gamepad_DPad_Left{89}, Gamepad_DPad_Right{90};
inline const FKey Gamepad_LeftTrigger{91}, Gamepad_RightTrigger{92}, LeftMouseButton{93}, Gamepad_LeftX{94}, Gamepad_LeftY{95}, Mouse2D{96};
}

enum class EInputActionValueType { Boolean, Axis1D, Axis2D };
class UInputAction : public UObject { public: EInputActionValueType ValueType = EInputActionValueType::Boolean; };
class UInputMappingContext : public UObject { public: void MapKey(UInputAction*, const FKey&) {} };
struct FInputActionValue {
	using Axis1D = double;
	using Axis2D = FVector2D;
	template <typename T> T Get() const { return T{}; }
};
class UEnhancedPlayerInput : public UObject {
public:
	FInputActionValue GetActionValue(const UInputAction*) const { return {}; }
};
class UEnhancedInputLocalPlayerSubsystem : public UObject {
public:
	void AddMappingContext(UInputMappingContext*, int) {}
};
class ULocalPlayer : public UObject {
public:
	UEnhancedInputLocalPlayerSubsystem* Sub = NewObject<UEnhancedInputLocalPlayerSubsystem>();
	template <typename T> T* GetSubsystem() const { return Sub; }
};

class APlayerController : public AActor {
public:
	UEnhancedPlayerInput* PlayerInput = NewObject<UEnhancedPlayerInput>();
	ULocalPlayer* Local = NewObject<ULocalPlayer>();
	bool bShowMouseCursor = false, bEnableClickEvents = false;
	ULocalPlayer* GetLocalPlayer() const { return Local; }
	void SetViewTarget(AActor*) {}
	bool GetMousePosition(float& X, float& Y) const { X = 0; Y = 0; return false; }
	bool DeprojectScreenPositionToWorld(double, double, FVector& O, FVector& D) const { O = {0, 0, 200}; D = {1, 0, -1}; return true; }
	void PlayDynamicForceFeedback(float, float, bool, bool, bool, bool) {}
};

class UGameViewportClient : public UObject { public: void SetForceDisableSplitscreen(bool) {} };
class UWorld {
public:
	AWorldSettings Settings;
	UGameViewportClient Viewport;
	double DeltaSeconds = 1.0 / 60.0;
	bool BloquerSpawn = false;
	AWorldSettings* GetWorldSettings() { return &Settings; }
	UGameViewportClient* GetGameViewport() { return &Viewport; }
	double GetDeltaSeconds() const { return DeltaSeconds; }
	template <typename T>
	T* SpawnActor(UClass*, const FTransform& P, const FActorSpawnParameters& = {}) {
		if (BloquerSpawn) return nullptr;
		T* A = new T();
		A->Monde = this;
		A->Transform = P;
		return A;
	}
	template <typename T>
	T* SpawnActor(UClass*, const FVector& Pos, const FRotator&, const FActorSpawnParameters& = {}) {
		return SpawnActor<T>(Pos, FRotator::ZeroRotator);
	}
	template <typename T>
	T* SpawnActor(const FVector& Pos, const FRotator&) {
		if (BloquerSpawn) return nullptr;
		T* A = new T();
		A->Monde = this;
		A->Transform.Translation = Pos;
		return A;
	}
	template <typename T>
	T* SpawnActorDeferred(UClass*, const FTransform& P, UObject* = nullptr, UObject* = nullptr, ESpawnActorCollisionHandlingMethod = ESpawnActorCollisionHandlingMethod::Undefined) {
		return SpawnActor<T>(nullptr, P);
	}
	bool LineTraceSingleByObjectType(FHitResult&, const FVector&, const FVector&, const FCollisionObjectQueryParams&, const FCollisionQueryParams&) { return false; }
	void LineTraceMultiByObjectType(TArray<FHitResult>&, const FVector&, const FVector&, const FCollisionObjectQueryParams&, const FCollisionQueryParams&) {}
	void OverlapMultiByObjectType(TArray<FOverlapResult>&, const FVector&, const FQuat&, const FCollisionObjectQueryParams&, const FCollisionShape&, const FCollisionQueryParams&) {}
};
template <typename T>
class TActorIterator {
public:
	explicit TActorIterator(UWorld*) {}
	explicit operator bool() const { return false; }
	T* operator*() const { return nullptr; }
	T* operator->() const { return nullptr; }
	void operator++() {}
};

// ─── UMG minimal ────────────────────────────────────────────────────────────
class UWidget : public UObject {
public:
	void RemoveFromParent() {}
	void SetToolTipText(const FText&) {}
	void SetIsEnabled(bool) {}
};
class UTextBlock : public UWidget {
public:
	void SetFont(const FSlateFontInfo&) {}
	void SetShadowOffset(const FVector2D&) {}
	void SetShadowColorAndOpacity(const FLinearColor&) {}
	void SetText(const FText&) {}
};
template <typename Sig>
struct FMulticastDelegate {
	template <typename Obj, typename Meth> void AddDynamic(Obj*, Meth) {}
};
class UButton : public UWidget {
public:
	FMulticastDelegate<void()> OnClicked;
	UWidget* Enfant = nullptr;
	void AddChild(UWidget* W) { Enfant = W; }
	UWidget* GetChildAt(int32) const { return Enfant; }
};
class UEditableTextBox : public UWidget {
public:
	FMulticastDelegate<void(const FText&)> OnTextChanged;
	void SetHintText(const FText&) {}
};
class UProgressBar : public UWidget { public: void SetPercent(float) {} };
class UCanvasPanelSlot : public UObject {
public:
	void SetAnchors(const FAnchors&) {}
	void SetAlignment(const FVector2D&) {}
	void SetAutoSize(bool) {}
	void SetPosition(const FVector2D&) {}
};
class UVerticalBoxSlot : public UObject {
public:
	void SetPadding(const FMargin&) {}
	void SetHorizontalAlignment(EHorizontalAlignment) {}
};
class UVerticalBox : public UWidget {
public:
	void ClearChildren() {}
	UVerticalBoxSlot* AddChildToVerticalBox(UWidget*) { return NewObject<UVerticalBoxSlot>(); }
};
class UCanvasPanel : public UWidget {
public:
	UCanvasPanelSlot* AddChildToCanvas(UWidget*) { return NewObject<UCanvasPanelSlot>(); }
};
class UWidgetTree : public UObject {
public:
	UWidget* RootWidget = nullptr;
	template <typename T> T* ConstructWidget(UClass*, FName = NAME_None) { return NewObject<T>(); }
};
class SWidget {};
template <typename T>
class TSharedRef {
public:
	TSharedPtr<T> P;
	explicit TSharedRef(TSharedPtr<T> Ptr) : P(std::move(Ptr)) {}
};
class UUserWidget : public UWidget {
public:
	using Super = UUserWidget;
	UWidgetTree* WidgetTree = NewObject<UWidgetTree>();
	void AddToViewport() {}
	virtual TSharedRef<SWidget> RebuildWidget() { return TSharedRef<SWidget>(MakeShared<SWidget>()); }
};
template <typename T>
T* CreateWidget(APlayerController*, UClass*) {
	T* W = NewObject<T>();
	return W;
}

// ─── Séquences, ChaosVehicles, AssetRegistry, Console ───────────────────────
struct FFrameRateSeconds { double AsSeconds() const { return 1.0; } };
struct FMovieSceneSequencePlaybackSettings {};
class ULevelSequence : public UObject {};
class ALevelSequenceActor : public AActor {};
class ULevelSequencePlayer : public UObject {
public:
	static ULevelSequencePlayer* CreateLevelSequencePlayer(UWorld*, ULevelSequence*, const FMovieSceneSequencePlaybackSettings&, ALevelSequenceActor*&) { return nullptr; }
	bool IsPlaying() const { return false; }
	void Play() {}
	void Stop() {}
	FFrameRateSeconds GetDuration() const { return {}; }
};

namespace Chaos { struct FSimpleWheeledVehicle {}; }
namespace ESweepShape { enum Type { Raycast }; }
namespace EVehicleDifferential { enum Type { AllWheelDrive }; }
struct FChaosWheelSetup { UClass* WheelClass = nullptr; FName BoneName; FVector AdditionalOffset; };
struct FRichCurve { void Reset() {} void AddKey(float, float) {} };
struct FRichCurveWrap { FRichCurve C; FRichCurve* GetRichCurve() { return &C; } };
struct FEngineSetup { float MaxTorque = 0, MaxRPM = 0, EngineIdleRPM = 0; FRichCurveWrap TorqueCurve; };
struct FTransmissionSetup { bool bUseAutomaticGears = false, bUseAutoReverse = false; float FinalRatio = 1; std::vector<float> ForwardGearRatios, ReverseGearRatios; };
struct FDifferentialSetup { EVehicleDifferential::Type DifferentialType = EVehicleDifferential::AllWheelDrive; };
struct FWheelState { bool bIsValid = false, bInContact = false; };
class UChaosVehicleWheel : public UObject {
public:
	float WheelRadius = 0, WheelWidth = 0, WheelMass = 0, MaxSteerAngle = 0, MaxBrakeTorque = 0, MaxHandBrakeTorque = 0;
	float SuspensionMaxRaise = 0, SuspensionMaxDrop = 0, SpringPreload = 0, SuspensionDampingRatio = 0, FrictionForceMultiplier = 1, SpringRate = 250;
	bool bAffectedBySteering = false, bAffectedByBrake = false, bAffectedByHandbrake = false, bAffectedByEngine = false;
	ESweepShape::Type SweepShape = ESweepShape::Raycast;
};
class UChaosWheeledVehicleMovementComponent : public UObject {
public:
	using Super = UChaosWheeledVehicleMovementComponent;
	float Mass = 1000;
	FEngineSetup EngineSetup;
	FTransmissionSetup TransmissionSetup;
	FDifferentialSetup DifferentialSetup;
	TArray<FChaosWheelSetup> WheelSetups;
	bool bReverseAsBrake = false;
	void SetRequiresControllerForInputs(bool) {}
	void RecreatePhysicsState() {}
	virtual void SetupVehicle(TUniquePtr<Chaos::FSimpleWheeledVehicle>&) {}
	int32 GetNumWheels() const { return 0; }
	FWheelState GetWheelState(int32) const { return {}; }
	void SetThrottleInput(float) {}
	void SetSteeringInput(float) {}
	void SetBrakeInput(float) {}
	double GetForwardSpeed() const { return 0; }
	int32 GetTargetGear() const { return 1; }
	void SetTargetGear(int32, bool) {}
};
struct IConsoleVariable { void Set(int32, int) {} };
struct IConsoleManager { static IConsoleManager& Get() { static IConsoleManager M; return M; } IConsoleVariable* FindConsoleVariable(const char*) { return nullptr; } };

struct FAssetData { FTopLevelAssetPath AssetClassPath; UObject* GetAsset() const { return nullptr; } };
struct IAssetRegistry { void GetAssetsByPath(FName, TArray<FAssetData>&, bool) {} };
struct FAssetRegistryModule { IAssetRegistry& Get() { static IAssetRegistry R; return R; } };

// ─── WebSockets et plate-forme simulés (pour les preuves d'attaque) ────────
template <typename... Args>
struct TDelegateFaux {
	std::vector<std::function<void(Args...)>> Liste;
	template <typename F> void AddLambda(F&& f) { Liste.emplace_back(std::forward<F>(f)); }
	void Clear() { Liste.clear(); }
	void Broadcast(Args... args) {
		auto Copie = Liste;
		for (auto& f : Copie) if (f) f(args...);
	}
};

class IWebSocket {
public:
	virtual ~IWebSocket() = default;
	virtual TDelegateFaux<>& OnConnected() = 0;
	virtual TDelegateFaux<const FString&>& OnMessage() = 0;
	virtual TDelegateFaux<int32, const FString&, bool>& OnClosed() = 0;
	virtual TDelegateFaux<const FString&>& OnConnectionError() = 0;
	virtual void Connect() = 0;
	virtual void Close(int32 Code = 1000, const FString& Raison = FString()) = 0;
	virtual void Send(const FString& Texte) = 0;
};

class FSaveGame : public UObject { public: using USaveGame = FSaveGame; };
using USaveGame = FSaveGame;

namespace HumalisFaux {
struct SocketFaux final : IWebSocket {
	FString Url;
	TDelegateFaux<> ConnecteEvt;
	TDelegateFaux<const FString&> MessageEvt;
	TDelegateFaux<int32, const FString&, bool> FermeEvt;
	TDelegateFaux<const FString&> ErreurEvt;
	std::vector<FString> Envoyes;
	bool Ferme = false;
	TDelegateFaux<>& OnConnected() override { return ConnecteEvt; }
	TDelegateFaux<const FString&>& OnMessage() override { return MessageEvt; }
	TDelegateFaux<int32, const FString&, bool>& OnClosed() override { return FermeEvt; }
	TDelegateFaux<const FString&>& OnConnectionError() override { return ErreurEvt; }
	void Connect() override { if (SurConnexion) SurConnexion(*this); }
	void Close(int32 Code = 1000, const FString& Raison = FString()) override { Ferme = true; if (SurFermeture) SurFermeture(*this, Code, Raison); }
	void Send(const FString& Texte) override { Envoyes.push_back(Texte); if (SurEnvoi) SurEnvoi(*this, Texte); }
	std::function<void(SocketFaux&)> SurConnexion;
	std::function<void(SocketFaux&, const FString&)> SurEnvoi;
	std::function<void(SocketFaux&, int32, const FString&)> SurFermeture;
};

inline std::vector<TSharedPtr<SocketFaux>> SocketsCrees;
inline std::function<void(SocketFaux&)> AuConnecterSocket;
inline std::function<void(SocketFaux&, const FString&)> AuEnvoyerSocket;
inline std::function<void(SocketFaux&, int32, const FString&)> AuFermerSocket;
inline std::function<void()> AuTickCore;
inline USaveGame* EmplacementSauvegarde = nullptr;
inline std::function<USaveGame*()> CreerSauvegardeFaux;
inline std::vector<std::string> Journaux;
inline std::vector<std::string> MessagesEcran;
inline int DernierCodeSortie = -1;
inline bool QuitteDemande = false;
inline UWorld MondeDefaut;
inline APlayerController JoueurDefaut;

inline void Journal(const char* Verb, const FString& Msg) {
	Journaux.push_back(std::string(Verb) + ":" + Msg.S);
}
} // namespace HumalisFaux

class FWebSocketsModule {
public:
	static FWebSocketsModule& Get() { static FWebSocketsModule M; return M; }
	TSharedPtr<IWebSocket> CreateWebSocket(const FString& Url, const FString&) {
		auto S = std::make_shared<HumalisFaux::SocketFaux>();
		S->Url = Url;
		S->SurConnexion = HumalisFaux::AuConnecterSocket;
		S->SurEnvoi = HumalisFaux::AuEnvoyerSocket;
		S->SurFermeture = HumalisFaux::AuFermerSocket;
		HumalisFaux::SocketsCrees.push_back(TSharedPtr<HumalisFaux::SocketFaux>(S));
		return TSharedPtr<IWebSocket>(S);
	}
};

struct FModuleManager {
	template <typename T> static T& LoadModuleChecked(const char*) { static T M; return M; }
};

struct FTSBackgroundableTicker {
	static FTSBackgroundableTicker& GetCoreTicker() { static FTSBackgroundableTicker T; return T; }
	void Tick(float) { if (HumalisFaux::AuTickCore) HumalisFaux::AuTickCore(); }
};

struct FPlatformTime {
	static double Seconds() {
		static double T = 0.0;
		T += 0.02;
		return T;
	}
};
struct FPlatformProcess { static void Sleep(float) {} };
struct FPlatformMisc {
	static FString GetEnvironmentVariable(const char* Nom) {
		const char* V = std::getenv(Nom);
		return V ? FString(V) : FString();
	}
	static void RequestExitWithStatus(bool, uint8 Code) {
		HumalisFaux::QuitteDemande = true;
		HumalisFaux::DernierCodeSortie = Code;
	}
};

struct FPaths {
	static FString ProjectSavedDir() {
		if (const char* d = std::getenv("HUMALIS_SAVED_DIR")) return FString(d);
		return FString((std::filesystem::current_path() / "saved").string());
	}
};
inline FString operator/(const FString& A, const char* B) { return A + "/" + B; }
struct IFileManager { static IFileManager& Get() { static IFileManager F; return F; } void MakeDirectory(const char*, bool) {} };
struct FCommandLine { static const char* Get() { return ""; } };
struct FParse {
	static bool Value(const char*, const char*, FString&) { return false; }
	static bool Value(const char*, const char*, int32&) { return false; }
};
struct FFileHelper { static bool SaveStringArrayToFile(const TArray<FString>&, const char*) { return true; } };

struct UEngine {
	void AddOnScreenDebugMessage(int, float, const FColor&, const FString& Msg) { HumalisFaux::MessagesEcran.push_back(Msg.S); }
};
inline UEngine GEngineObj;
inline UEngine* GEngine = &GEngineObj;

struct UGameplayStatics {
	static APlayerController* GetPlayerController(UObject*, int32 i) { return i == 0 ? &HumalisFaux::JoueurDefaut : nullptr; }
	static APlayerController* CreatePlayer(UObject*, int32, bool) { return NewObject<APlayerController>(); }
	static void PlaySound2D(UObject*, USoundBase*, float = 1.0f) {}
	static void PlaySoundAtLocation(UObject*, USoundBase*, const FVector&, float = 1.0f, float = 1.0f, float = 0.0f, USoundAttenuation* = nullptr) {}
	static UAudioComponent* CreateSound2D(UObject*, USoundBase*, float = 1.0f, float = 1.0f, float = 0.0f, UObject* = nullptr, bool = false) { return nullptr; }
	static UAudioComponent* SpawnSoundAtLocation(UObject*, USoundBase*, const FVector&, const FRotator&, float = 1.0f, float = 1.0f, float = 0.0f, USoundAttenuation* = nullptr, UObject* = nullptr, bool = false) { return nullptr; }
	static USaveGame* LoadGameFromSlot(const char*, int32) { return HumalisFaux::EmplacementSauvegarde; }
	static USaveGame* CreateSaveGameObject(UClass*) { return HumalisFaux::CreerSauvegardeFaux ? HumalisFaux::CreerSauvegardeFaux() : nullptr; }
	static bool SaveGameToSlot(USaveGame* S, const char*, int32) { HumalisFaux::EmplacementSauvegarde = S; return true; }
};
struct UKismetSystemLibrary {};
